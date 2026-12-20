import pytest
from sqlalchemy.exc import IntegrityError

from app.database import SessionLocal
from app.exceptions import ConflictError
from app.models.enums import DonationStatus, NGOAvailability, UserRole
from app.models.models import DonationRequest, RescueRecord
from app.services import lifecycle
from app.services.donations import get_donation
from conftest import iso_in


def advance(client, factory, user, donation_id, status):
    return client.patch(f"/api/donations/{donation_id}/status", json={"status": status}, headers=factory.headers(user))


def test_transition_table_is_closed_over_terminal_states():
    for terminal in (DonationStatus.DELIVERED, DonationStatus.REJECTED, DonationStatus.CANCELLED, DonationStatus.EXPIRED):
        assert lifecycle.TRANSITIONS[terminal] == frozenset()
    assert set(lifecycle.TRANSITIONS) == set(DonationStatus)


def test_full_rescue_happy_path(client, factory, ngo_user, create_donation, db):
    d = create_donation(quantity=20, unit="kg")
    h = factory.headers(ngo_user)

    r = client.post(f"/api/donations/{d['id']}/accept", json={"ngo_id": ngo_user.ngo_id}, headers=h)
    assert r.status_code == 200
    assert r.json()["claimed_by_ngo"]["id"] == ngo_user.ngo_id

    r = client.post(f"/api/donations/{d['id']}/schedule-pickup",
                    json={"pickup_time": iso_in(1), "fleet_assigned": "Van 7"}, headers=h)
    assert r.status_code == 200
    assert r.json()["status"] == "pickup_scheduled"
    assert r.json()["claimed_by_ngo"]["fleetAssigned"] == "Van 7"

    assert advance(client, factory, ngo_user, d["id"], "collected").json()["status"] == "picked_up"
    r = client.post(f"/api/donations/{d['id']}/complete", headers=h)
    assert r.json()["status"] == "delivered"

    record = db.query(RescueRecord).filter_by(donation_id=d["id"]).one()
    assert record.ngo_id == ngo_user.ngo_id
    assert record.food_rescued_kg == 20 and record.carbon_saved_kg == 36.0

    impact = client.get("/api/statistics/impact").json()
    assert impact["meals_rescued"] == 30 and impact["food_rescued_kg"] == 20.0 and impact["rescue_success_rate"] == 100.0

    history = client.get(f"/api/donations/{d['id']}/history", headers=h).json()
    assert [e["to_status"] for e in history] == ["available", "accepted", "pickup_scheduled", "picked_up", "delivered"]


def test_invalid_transitions_are_rejected(client, factory, ngo_user, admin, create_donation):
    d = create_donation()
    r = advance(client, factory, admin, d["id"], "completed")
    assert r.status_code == 409 and r.json()["code"] == "invalid_transition"
    assert "Allowed" in r.json()["detail"]

    r = client.post(f"/api/donations/{d['id']}/schedule-pickup", json={"pickup_time": iso_in(1)},
                    headers=factory.headers(admin))
    assert r.status_code == 409  # must be accepted first (no more silent NGO-102 assignment)
    assert advance(client, factory, admin, d["id"], "banana").status_code == 422


def test_only_claiming_ngo_or_admin_can_progress(client, factory, ngo_user, donor, create_donation):
    d = create_donation()
    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))

    other_ngo_user = factory.user(UserRole.NGO)
    r = advance(client, factory, other_ngo_user, d["id"], "collected")
    assert r.status_code == 403 and r.json()["code"] == "not_claim_owner"
    assert advance(client, factory, donor, d["id"], "collected").status_code == 403
    assert advance(client, factory, ngo_user, d["id"], "collected").status_code == 200


def test_ngo_cannot_claim_for_another_ngo(client, factory, ngo_user, create_donation):
    d = create_donation()
    r = client.post(f"/api/donations/{d['id']}/accept", json={"ngo_id": "NGO-SOMEONE-ELSE"}, headers=factory.headers(ngo_user))
    assert r.status_code == 403 and r.json()["code"] == "ngo_mismatch"


def test_donor_cannot_accept_and_admin_must_name_ngo(client, factory, donor, admin, ngo_user, create_donation):
    d = create_donation()
    assert client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(donor)).status_code == 403
    assert client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(admin)).status_code == 422
    r = client.post(f"/api/donations/{d['id']}/accept", json={"ngo_id": ngo_user.ngo_id}, headers=factory.headers(admin))
    assert r.status_code == 200


def test_off_duty_ngo_cannot_claim(client, factory, create_donation):
    ngo = factory.ngo(availability=NGOAvailability.OFF_DUTY)
    user = factory.user(UserRole.NGO, ngo=ngo)
    d = create_donation()
    r = client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(user))
    assert r.status_code == 409 and r.json()["code"] == "ngo_off_duty"


def test_second_claim_loses(client, factory, ngo_user, create_donation):
    d = create_donation()
    rival = factory.user(UserRole.NGO)
    assert client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user)).status_code == 200
    r = client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(rival))
    assert r.status_code == 409
    assert client.get(f"/api/donations/{d['id']}").json()["claimed_by_ngo"]["id"] == ngo_user.ngo_id


def test_compare_and_set_rejects_stale_writes(create_donation):
    d = create_donation()
    with SessionLocal() as a, SessionLocal() as b:
        stale = get_donation(a, d["id"])  # still "available" in session A
        fresh = get_donation(b, d["id"])
        assert lifecycle.compare_and_set_status(b, fresh, DonationStatus.AVAILABLE, DonationStatus.CANCELLED)
        b.commit()
        assert not lifecycle.compare_and_set_status(
            a, stale, DonationStatus.AVAILABLE, DonationStatus.ACCEPTED, raise_on_conflict=False
        )
        with pytest.raises(ConflictError):
            lifecycle.compare_and_set_status(a, stale, DonationStatus.AVAILABLE, DonationStatus.ACCEPTED)


def test_database_enforces_one_claim_per_donation(factory, create_donation):
    d = create_donation()
    ngo_a, ngo_b = factory.ngo(), factory.ngo()
    with SessionLocal() as s:
        s.add(DonationRequest(donation_id=d["id"], ngo_id=ngo_a.id))
        s.commit()
        s.add(DonationRequest(donation_id=d["id"], ngo_id=ngo_b.id))
        with pytest.raises(IntegrityError):
            s.commit()


def test_repeating_current_status_is_a_noop(client, factory, ngo_user, create_donation):
    d = create_donation()
    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    r = advance(client, factory, ngo_user, d["id"], "accepted")
    assert r.status_code == 200 and r.json()["status"] == "accepted"


def test_status_endpoint_accepted_performs_a_claim(client, factory, ngo_user, create_donation):
    # Legacy frontend "Advance to: Accepted" button uses the status endpoint.
    d = create_donation()
    r = advance(client, factory, ngo_user, d["id"], "ACCEPTED")
    assert r.status_code == 200
    assert r.json()["claimed_by_ngo"]["id"] == ngo_user.ngo_id


def test_pickup_time_must_fit_the_deadline(client, factory, ngo_user, create_donation):
    d = create_donation(pickup_deadline=iso_in(2))
    h = factory.headers(ngo_user)
    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=h)
    assert client.post(f"/api/donations/{d['id']}/schedule-pickup", json={"pickup_time": iso_in(3)}, headers=h).status_code == 422
    assert client.post(f"/api/donations/{d['id']}/schedule-pickup", json={"pickup_time": iso_in(-1)}, headers=h).status_code == 422
    first = client.post(f"/api/donations/{d['id']}/schedule-pickup", json={"pickup_time": iso_in(1)}, headers=h)
    again = client.post(f"/api/donations/{d['id']}/schedule-pickup", json={"pickup_time": iso_in(1.5)}, headers=h)
    assert first.status_code == again.status_code == 200  # rescheduling allowed


def test_cancel_after_collection_is_not_allowed(client, factory, donor, ngo_user, create_donation):
    d = create_donation()
    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    advance(client, factory, ngo_user, d["id"], "collected")
    r = client.delete(f"/api/donations/{d['id']}", headers=factory.headers(donor))
    assert r.status_code == 409


def test_only_admin_can_expire_manually(client, factory, donor, admin, create_donation):
    d = create_donation()
    assert advance(client, factory, donor, d["id"], "expired").status_code == 403
    assert advance(client, factory, admin, d["id"], "expired").json()["status"] == "expired"
