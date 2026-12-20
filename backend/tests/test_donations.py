import datetime as dt

import pytest

from app.models.enums import UserRole
from conftest import donation_payload, iso_in


def test_create_requires_authentication_and_donor_role(client, factory, ngo_user):
    assert client.post("/api/donations", json=donation_payload()).status_code == 401
    r = client.post("/api/donations", json=donation_payload(), headers=factory.headers(ngo_user))
    assert r.status_code == 403
    assert r.json()["code"] == "insufficient_role"


def test_create_assigns_identity_and_computes_fields(client, factory, donor):
    payload = donation_payload(donor_id="someone-else", donor_name="Spoofed Org", urgency="low", quantity=40)
    r = client.post("/api/donations", json=payload, headers=factory.headers(donor))
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["donor_id"] == donor.id
    assert d["donor_name"] == "Test Bistro"
    assert d["status"] == "available"
    assert d["urgency"] == "critical"    # computed (3h, hot cooked food scores 86/100), not the client's "low"
    assert d["estimated_meals"] == 60    # 40 x 1.5
    assert d["pickup_deadline"].endswith("Z")
    assert d["claimed_by_ngo"] is None


def test_admin_posts_on_behalf_of_a_donor(client, factory, admin, donor):
    r = client.post("/api/donations", json=donation_payload(), headers=factory.headers(admin))
    assert r.status_code == 422  # donor_id required for admins
    r = client.post("/api/donations", json=donation_payload(donor_id=donor.id), headers=factory.headers(admin))
    assert r.status_code == 201
    assert r.json()["donor_id"] == donor.id


def test_deadline_timezone_is_preserved(client, factory, donor):
    ist = dt.timezone(dt.timedelta(hours=5, minutes=30))
    local_deadline = (dt.datetime.now(ist) + dt.timedelta(hours=2)).replace(microsecond=0)
    r = client.post("/api/donations", json=donation_payload(pickup_deadline=local_deadline.isoformat()),
                    headers=factory.headers(donor))
    returned = dt.datetime.fromisoformat(r.json()["pickup_deadline"].replace("Z", "+00:00"))
    assert returned == local_deadline  # same instant, expressed in UTC
    assert 1.9 < r.json()["hours_remaining"] <= 2.0


@pytest.mark.parametrize(
    "overrides",
    [
        {"category": "Garbage"},
        {"quantity": 0},
        {"quantity": 10_000_000},
        {"temperature_requirement": "lukewarm"},
        {"pickup_deadline": iso_in(-2)},
        {"pickup_deadline": iso_in(30)},        # cooked meals: max 24h window
        {"latitude": 37.7, "longitude": None},  # coordinates must be paired
        {"latitude": 123, "longitude": 10},
        {"image_url": "javascript:alert(1)"},
        {"food_name": "x"},
        {"pickup_location": ""},
    ],
)
def test_create_rejects_invalid_input(client, factory, donor, overrides):
    r = client.post("/api/donations", json=donation_payload(**overrides), headers=factory.headers(donor))
    assert r.status_code == 422, overrides


def test_long_window_allowed_for_shelf_stable_food(client, factory, donor):
    r = client.post("/api/donations", json=donation_payload(category="Packaged & Canned", pickup_deadline=iso_in(72),
                                                            temperature_requirement="ambient"),
                    headers=factory.headers(donor))
    assert r.status_code == 201


def test_list_and_filters(client, create_donation):
    create_donation(food_name="Sourdough 100% Rye", category="Bakery & Pastry", temperature_requirement="ambient",
                    pickup_deadline=iso_in(20))
    create_donation(food_name="Paneer Curry")

    assert len(client.get("/api/donations").json()) == 2
    assert len(client.get("/api/donations?status=all&category=All").json()) == 2
    assert [d["food_name"] for d in client.get("/api/donations", params={"category": "Bakery & Pastry"}).json()] == ["Sourdough 100% Rye"]
    assert len(client.get("/api/donations", params={"search": "100%"}).json()) == 1      # % is matched literally
    assert len(client.get("/api/donations?search=curry").json()) == 1
    assert [d["urgency"] for d in client.get("/api/donations?urgency=critical").json()] == ["critical"]
    assert client.get("/api/donations?status=banana").status_code == 422
    assert len(client.get("/api/donations?limit=1").json()) == 1
    # Ordered by deadline, soonest first.
    assert client.get("/api/donations").json()[0]["food_name"] == "Paneer Curry"


def test_get_unknown_donation_has_consistent_error_shape(client):
    r = client.get("/api/donations/DON-NOPE")
    assert r.status_code == 404
    assert r.json() == {"detail": "Donation not found", "code": "not_found"}


def test_patch_cannot_change_status(client, factory, donor, create_donation):
    d = create_donation()
    r = client.patch(f"/api/donations/{d['id']}", json={"status": "completed"}, headers=factory.headers(donor))
    assert r.status_code == 422
    assert client.get(f"/api/donations/{d['id']}").json()["status"] == "available"


def test_patch_ownership_and_editability(client, factory, donor, ngo_user, create_donation):
    d = create_donation()
    other = factory.user(UserRole.DONOR)
    assert client.patch(f"/api/donations/{d['id']}", json={"quantity": 10}, headers=factory.headers(other)).status_code == 403

    r = client.patch(f"/api/donations/{d['id']}", json={"quantity": 10}, headers=factory.headers(donor))
    assert r.status_code == 200
    assert r.json()["estimated_meals"] == 15

    bad = client.patch(f"/api/donations/{d['id']}", json={"pickup_deadline": iso_in(48)}, headers=factory.headers(donor))
    assert bad.status_code == 422  # beyond the cooked-meals window

    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    locked = client.patch(f"/api/donations/{d['id']}", json={"quantity": 5}, headers=factory.headers(donor))
    assert locked.status_code == 409 and locked.json()["code"] == "not_editable"


def test_cancel_by_owner_and_history(client, factory, donor, create_donation):
    d = create_donation()
    other = factory.user(UserRole.DONOR)
    assert client.delete(f"/api/donations/{d['id']}", headers=factory.headers(other)).status_code == 403

    r = client.delete(f"/api/donations/{d['id']}", headers=factory.headers(donor))
    assert r.status_code == 200
    assert r.json() == {"message": f"Donation {d['id']} cancelled successfully."}
    assert client.get(f"/api/donations/{d['id']}").json()["status"] == "cancelled"

    history = client.get(f"/api/donations/{d['id']}/history", headers=factory.headers(donor)).json()
    assert [(e["from_status"], e["to_status"]) for e in history] == [(None, "available"), ("available", "cancelled")]
    assert client.get(f"/api/donations/{d['id']}/history").status_code == 401


def test_ai_analysis_endpoint(client, create_donation):
    d = create_donation(storage_information="")
    r = client.get(f"/api/donations/{d['id']}/ai-analysis")
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "deterministic_engine"
    assert body["handling_considerations"]
    assert any("Missing specific food safety" in w for w in body["safety_warnings"])


def test_filter_by_claiming_ngo(client, factory, create_donation, ngo_user):
    claimed = create_donation()
    create_donation(food_name="Unclaimed Bread")
    assert client.post(f"/api/donations/{claimed['id']}/accept", json={}, headers=factory.headers(ngo_user)).status_code == 200
    res = client.get("/api/donations", params={"ngo_id": ngo_user.ngo_id})
    assert [d["id"] for d in res.json()] == [claimed["id"]]
    assert client.get("/api/donations", params={"ngo_id": "NGO-NONE"}).json() == []
