import datetime as dt

from sqlalchemy import update

from app.config import settings
from app.database import SessionLocal
from app.models.enums import DonationStatus
from app.models.models import Donation, DonationStatusEvent
from app.services.expiry import EXPIRY_NOTE, expire_overdue_donations

UTC = dt.timezone.utc


def set_deadline(donation_id: str, hours_from_now: float):
    with SessionLocal() as s:
        s.execute(
            update(Donation)
            .where(Donation.id == donation_id)
            .values(pickup_deadline=dt.datetime.now(UTC) + dt.timedelta(hours=hours_from_now))
        )
        s.commit()


def test_available_donation_expires_after_deadline(client, create_donation):
    d = create_donation()
    set_deadline(d["id"], -0.1)

    listed = client.get("/api/donations?status=available").json()
    assert listed == []  # stale food is never offered
    body = client.get(f"/api/donations/{d['id']}").json()
    assert body["status"] == "expired" and body["is_expired"] is True

    with SessionLocal() as s:
        event = s.query(DonationStatusEvent).filter_by(donation_id=d["id"], to_status=DonationStatus.EXPIRED).one()
        assert event.note == EXPIRY_NOTE and event.actor_user_id is None


def test_claimed_donation_gets_grace_period(client, factory, ngo_user, create_donation):
    grace_hours = settings.claimed_expiry_grace_minutes / 60
    within, beyond = create_donation(), create_donation()
    for d in (within, beyond):
        client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    set_deadline(within["id"], -grace_hours / 2)
    set_deadline(beyond["id"], -grace_hours * 2)

    with SessionLocal() as s:
        assert expire_overdue_donations(s) == [beyond["id"]]
    assert client.get(f"/api/donations/{within['id']}").json()["status"] == "accepted"


def test_collected_food_never_auto_expires(client, factory, ngo_user, create_donation):
    d = create_donation()
    h = factory.headers(ngo_user)
    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=h)
    client.patch(f"/api/donations/{d['id']}/status", json={"status": "collected"}, headers=h)
    set_deadline(d["id"], -48)
    assert client.get(f"/api/donations/{d['id']}").json()["status"] == "collected"


def test_claiming_an_overdue_donation_fails_and_expires_it(client, factory, ngo_user, create_donation):
    d = create_donation()
    set_deadline(d["id"], -0.01)
    # Call the service path directly (the GET sweep would expire it first).
    r = client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    assert r.status_code == 409 and r.json()["code"] == "donation_expired"
    assert client.get(f"/api/donations/{d['id']}").json()["status"] == "expired"


def test_admin_expiry_endpoint(client, factory, admin, donor, create_donation):
    d = create_donation()
    set_deadline(d["id"], -1)
    assert client.post("/api/admin/expiry/run", headers=factory.headers(donor)).status_code == 403
    r = client.post("/api/admin/expiry/run", headers=factory.headers(admin))
    assert r.json() == {"expired_count": 1, "donation_ids": [d["id"]]}


def test_expired_donations_count_against_success_rate(client, factory, ngo_user, create_donation):
    done, lost = create_donation(), create_donation()
    h = factory.headers(ngo_user)
    client.post(f"/api/donations/{done['id']}/accept", json={}, headers=h)
    client.patch(f"/api/donations/{done['id']}/status", json={"status": "collected"}, headers=h)
    client.post(f"/api/donations/{done['id']}/complete", headers=h)
    set_deadline(lost["id"], -1)
    assert client.get("/api/statistics/impact").json()["rescue_success_rate"] == 50.0
