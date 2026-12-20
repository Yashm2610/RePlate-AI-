import datetime as dt

from app.ai.engine import analyze_food_urgency
from app.models.enums import NGOAvailability, UserRole
from app.services.matching import haversine_km
from conftest import iso_in


def matches(client, donation_id):
    r = client.get(f"/api/donations/{donation_id}/match-ngos")
    assert r.status_code == 200
    return {m["ngo_id"]: m for m in r.json()}, r.json()


def test_haversine_known_distance():
    # San Francisco City Hall -> Los Angeles City Hall is ~559 km.
    assert 555 < haversine_km(37.7793, -122.4193, 34.0537, -118.2428) < 563
    assert haversine_km(37.0, -122.0, 37.0, -122.0) == 0


def test_proximity_is_computed_per_ngo(client, factory, create_donation):
    near = factory.ngo(lat=37.7795, lng=-122.4185)   # ~0.1 km from the pickup
    far = factory.ngo(lat=37.6879, lng=-122.4702)    # ~11 km away
    d = create_donation()
    by_id, ranked = matches(client, d["id"])
    assert by_id[near.id]["score_breakdown"]["proximity_score"] > by_id[far.id]["score_breakdown"]["proximity_score"]
    assert by_id[near.id]["distance_source"] == "coordinates"
    assert ranked[0]["ngo_id"] == near.id


def test_hard_eligibility_rules(client, factory, create_donation):
    good = factory.ngo()
    unverified = factory.ngo(verified=False)
    off_duty = factory.ngo(availability=NGOAvailability.OFF_DUTY)
    bakery_only = factory.ngo(categories=["Bakery & Pastry"])
    no_drivers = factory.ngo(active_drivers=0)
    d = create_donation()  # Cooked Meals
    by_id, ranked = matches(client, d["id"])

    assert by_id[good.id]["eligible"] is True
    assert "verification is pending" in by_id[unverified.id]["ineligibility_reasons"]
    assert "is off-duty" in by_id[off_duty.id]["ineligibility_reasons"]
    assert "does not accept cooked meals" in by_id[bakery_only.id]["ineligibility_reasons"]
    assert "has no active drivers" in by_id[no_drivers.id]["ineligibility_reasons"]
    assert not any(m["is_recommended"] for m in ranked if not m["eligible"])
    # Eligible NGOs always rank first.
    first_ineligible = next(i for i, m in enumerate(ranked) if not m["eligible"])
    assert all(m["eligible"] for m in ranked[:first_ineligible])


def test_cold_chain_requirement_affects_fleet_score(client, factory, create_donation):
    cold = factory.ngo(refrigerated_fleet=True)
    plain = factory.ngo(refrigerated_fleet=False)
    d = create_donation(temperature_requirement="chilled", category="Dairy & Refrigerated",
                        storage_information="Chilled at 3°C")
    by_id, _ = matches(client, d["id"])
    assert by_id[cold.id]["score_breakdown"]["fleet_score"] == 20
    assert by_id[plain.id]["score_breakdown"]["fleet_score"] == 5


def test_remaining_capacity_shrinks_after_claims(client, factory, create_donation):
    ngo = factory.ngo(quota=100)
    user = factory.user(UserRole.NGO, ngo=ngo)
    first = create_donation(quantity=40)   # 60 meals
    second = create_donation(quantity=40)
    before, _ = matches(client, second["id"])
    assert before[ngo.id]["remaining_capacity_meals"] == 100

    client.post(f"/api/donations/{first['id']}/accept", json={}, headers=factory.headers(user))
    after, _ = matches(client, second["id"])
    assert after[ngo.id]["remaining_capacity_meals"] == 40
    assert after[ngo.id]["score_breakdown"]["capacity_score"] < before[ngo.id]["score_breakdown"]["capacity_score"]


def test_unreachable_before_deadline_is_ineligible(client, factory, create_donation):
    far = factory.ngo(lat=38.58, lng=-121.49)  # Sacramento, ~120 km away
    d = create_donation(pickup_deadline=iso_in(0.5))
    by_id, _ = matches(client, d["id"])
    assert by_id[far.id]["eligible"] is False
    assert any("min to collect" in r for r in by_id[far.id]["ineligibility_reasons"])


def test_falls_back_to_donor_reported_distance(client, factory, create_donation):
    ngo = factory.ngo()
    d = create_donation(latitude=None, longitude=None, distance_miles=1.5)
    by_id, _ = matches(client, d["id"])
    assert by_id[ngo.id]["distance_source"] == "donor_reported"
    assert by_id[ngo.id]["distance_km"] == round(1.5 * 1.609344, 2)


def test_urgency_engine_rules():
    now = dt.datetime.now(dt.timezone.utc)
    critical = analyze_food_urgency("Cooked Meals", now + dt.timedelta(hours=1.2), 60, "65°C held", "hot-holding", now=now)
    assert critical["urgency_level"] == "critical" and critical["priority_score"] >= 85

    relaxed = analyze_food_urgency("Packaged & Canned", now + dt.timedelta(hours=20), 60, "dry store shelves", "ambient", now=now)
    assert relaxed["urgency_level"] in ("low", "medium") and relaxed["priority_score"] < 60

    expired = analyze_food_urgency("Cooked Meals", now - dt.timedelta(hours=1), 10, "", "ambient", now=now)
    assert expired["is_expired"] and expired["hours_remaining"] == 0
    assert any(w.startswith("EXPIRED") for w in expired["safety_warnings"])

    dairy = analyze_food_urgency("Dairy & Refrigerated", now + dt.timedelta(hours=5), 10, "on the loading dock shelf", "chilled", now=now)
    assert any("refrigeration" in w for w in dairy["safety_warnings"])

    naive = analyze_food_urgency("Bakery & Pastry", (now + dt.timedelta(hours=3)).replace(tzinfo=None), 10, "", "ambient", now=now)
    assert 2.9 < naive["hours_remaining"] <= 3.0
