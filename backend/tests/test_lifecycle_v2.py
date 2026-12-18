"""Lifecycle v2: matched offers, pickup inspection (picked_up / rejected), delivery confirmation, aliases."""
from app.models.enums import DonationStatus, UserRole
from app.models.models import FoodSafetyCheck, RescueRecord
from conftest import iso_in

PASS = {"passed": True, "packaging_intact": True, "appearance_ok": True, "temperature_c": 4.5, "notes": ""}


def _accept(client, factory, ngo_user, d):
    r = client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    assert r.status_code == 200, r.text


def test_legacy_names_are_aliases():
    assert DonationStatus("collected") is DonationStatus.PICKED_UP
    assert DonationStatus("completed") is DonationStatus.DELIVERED


def test_list_filter_accepts_legacy_name(client, factory, ngo_user, create_donation):
    d = create_donation()
    _accept(client, factory, ngo_user, d)
    client.post(f"/api/donations/{d['id']}/pickup", json=PASS, headers=factory.headers(ngo_user))
    ids = [x["id"] for x in client.get("/api/donations?status=collected").json()]
    assert d["id"] in ids


def test_offer_accept_by_matched_ngo_only(client, factory, donor, ngo_user, create_donation):
    d = create_donation()
    r = client.post(f"/api/donations/{d['id']}/offer", json={"ngo_id": ngo_user.ngo_id}, headers=factory.headers(donor))
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "matched" and body["matched_ngo"]["id"] == ngo_user.ngo_id

    other = factory.user(UserRole.NGO)
    r = client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(other))
    assert r.status_code == 409 and r.json()["code"] == "offered_to_other_ngo"

    r = client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    assert r.status_code == 200 and r.json()["status"] == "accepted" and r.json()["matched_ngo"] is None


def test_decline_returns_to_available(client, factory, donor, ngo_user, create_donation):
    d = create_donation()
    client.post(f"/api/donations/{d['id']}/offer", json={"ngo_id": ngo_user.ngo_id}, headers=factory.headers(donor))
    other = factory.user(UserRole.NGO)
    assert client.post(f"/api/donations/{d['id']}/decline", json={}, headers=factory.headers(other)).status_code == 403

    r = client.post(f"/api/donations/{d['id']}/decline", json={"reason": "No van today"}, headers=factory.headers(ngo_user))
    assert r.status_code == 200 and r.json()["status"] == "available"
    history = client.get(f"/api/donations/{d['id']}/history", headers=factory.headers(donor)).json()
    assert history[-1]["note"].endswith("No van today")


def test_donor_can_withdraw_offer_and_offer_needs_verified_ngo(client, factory, donor, create_donation):
    d = create_donation()
    unverified = factory.ngo(verified=False)
    r = client.post(f"/api/donations/{d['id']}/offer", json={"ngo_id": unverified.id}, headers=factory.headers(donor))
    assert r.status_code == 403

    ngo = factory.ngo()
    client.post(f"/api/donations/{d['id']}/offer", json={"ngo_id": ngo.id}, headers=factory.headers(donor))
    r = client.post(f"/api/donations/{d['id']}/decline", headers=factory.headers(donor))
    assert r.status_code == 200 and r.json()["status"] == "available"


def test_matched_cannot_be_set_via_generic_status(client, factory, admin, create_donation):
    d = create_donation()
    r = client.patch(f"/api/donations/{d['id']}/status", json={"status": "matched"}, headers=factory.headers(admin))
    assert r.status_code == 422


def test_pickup_inspection_pass_then_deliver(client, factory, ngo_user, create_donation, db):
    d = create_donation(quantity=10, unit="kg")
    _accept(client, factory, ngo_user, d)
    h = factory.headers(ngo_user)
    r = client.post(f"/api/donations/{d['id']}/pickup", json=PASS, headers=h)
    assert r.status_code == 200 and r.json()["status"] == "picked_up"

    r = client.post(f"/api/donations/{d['id']}/deliver", json={"recipients_served": 42, "notes": "Evening shelter"}, headers=h)
    assert r.status_code == 200 and r.json()["status"] == "delivered"
    record = db.query(RescueRecord).filter_by(donation_id=d["id"]).one()
    assert record.recipients_served == 42

    checks = client.get(f"/api/donations/{d['id']}/safety-checks", headers=h).json()
    assert len(checks) == 1 and checks[0]["passed"] and checks[0]["stage"] == "pickup" and checks[0]["temperature_c"] == 4.5
    history = client.get(f"/api/donations/{d['id']}/history", headers=h).json()
    assert history[-1]["note"] == "Delivery confirmed, 42 people served: Evening shelter"


def test_failed_inspection_rejects_food(client, factory, ngo_user, create_donation, db):
    d = create_donation()
    _accept(client, factory, ngo_user, d)
    h = factory.headers(ngo_user)
    bad = {"passed": False, "packaging_intact": False, "appearance_ok": True, "notes": ""}
    assert client.post(f"/api/donations/{d['id']}/pickup", json=bad, headers=h).status_code == 422  # reason required

    bad["notes"] = "Containers split open"
    r = client.post(f"/api/donations/{d['id']}/pickup", json=bad, headers=h)
    assert r.status_code == 200 and r.json()["status"] == "rejected"
    assert db.query(FoodSafetyCheck).filter_by(donation_id=d["id"], passed=False).count() == 1
    # Terminal: nothing further, and it counts against the success rate.
    assert client.post(f"/api/donations/{d['id']}/deliver", headers=h).status_code == 409
    assert client.get("/api/statistics/impact").json()["rescue_success_rate"] == 0.0


def test_inconsistent_inspection_cannot_pass(client, factory, ngo_user, create_donation):
    d = create_donation()
    _accept(client, factory, ngo_user, d)
    body = {**PASS, "appearance_ok": False}
    r = client.post(f"/api/donations/{d['id']}/pickup", json=body, headers=factory.headers(ngo_user))
    assert r.status_code == 422


def test_only_claiming_ngo_records_pickup(client, factory, ngo_user, donor, create_donation):
    d = create_donation()
    _accept(client, factory, ngo_user, d)
    other = factory.user(UserRole.NGO)
    assert client.post(f"/api/donations/{d['id']}/pickup", json=PASS, headers=factory.headers(other)).status_code == 403
    assert client.post(f"/api/donations/{d['id']}/pickup", json=PASS, headers=factory.headers(donor)).status_code == 403


def test_deliver_requires_pickup_first(client, factory, ngo_user, create_donation):
    d = create_donation()
    _accept(client, factory, ngo_user, d)
    r = client.post(f"/api/donations/{d['id']}/deliver", headers=factory.headers(ngo_user))
    assert r.status_code == 409


def test_matched_donation_expires_at_deadline(client, factory, donor, ngo_user, create_donation, db):
    import datetime as dt

    from app.models.models import Donation
    from app.services.expiry import expire_overdue_donations

    d = create_donation()
    client.post(f"/api/donations/{d['id']}/offer", json={"ngo_id": ngo_user.ngo_id}, headers=factory.headers(donor))
    row = db.get(Donation, d["id"])
    future = row.pickup_deadline + dt.timedelta(minutes=1)
    assert d["id"] in expire_overdue_donations(db, now=future)
