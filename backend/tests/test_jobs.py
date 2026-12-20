"""Phase 6: background jobs, outbox consumers, Redis-optional rate limiting."""
import datetime as dt

import pytest
from sqlalchemy import select

from app import mailer, redis_client
from app.config import settings
from app.database import SessionLocal
from app.exceptions import TooManyRequestsError
from app.models.models import ConsumerCursor, Notification, OutboxEvent
from app.ratelimit import SlidingWindowLimiter
from app.services import jobs
from conftest import iso_in

UTC = dt.timezone.utc


@pytest.fixture
def override():
    """Temporarily change a field of the frozen Settings object."""
    saved = {}

    def _set(name, value):
        saved.setdefault(name, getattr(settings, name))
        object.__setattr__(settings, name, value)
        redis_client.reset()

    yield _set
    for name, value in saved.items():
        object.__setattr__(settings, name, value)
    redis_client.reset()


def _accept(client, factory, ngo_user, d):
    assert client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user)).status_code == 200


def test_reminder_sent_once_to_ngo_staff_near_deadline(client, factory, ngo_user, create_donation):
    soon = create_donation(pickup_deadline=iso_in(0.5))
    later = create_donation(pickup_deadline=iso_in(2.5))
    _accept(client, factory, ngo_user, soon)
    _accept(client, factory, ngo_user, later)
    with SessionLocal() as db:
        assert jobs.send_pickup_reminders(db) == 1
        assert jobs.send_pickup_reminders(db) == 0  # idempotent
    items = client.get("/api/notifications", headers=factory.headers(ngo_user)).json()["items"]
    reminders = [n for n in items if n["kind"] == "reminder"]
    assert len(reminders) == 1 and reminders[0]["donation_id"] == soon["id"]
    assert reminders[0]["title"].startswith("Pickup due soon")


def test_unclaimed_donations_get_no_reminder(create_donation):
    create_donation(pickup_deadline=iso_in(0.5))
    with SessionLocal() as db:
        assert jobs.send_pickup_reminders(db) == 0


def test_expiry_sweep_job(create_donation):
    d = create_donation(pickup_deadline=iso_in(1))
    with SessionLocal() as db:
        expired = jobs.run_expiry_sweep(db, now=dt.datetime.now(UTC) + dt.timedelta(hours=2))
    assert expired == [d["id"]]


def test_consumer_cursor_resumes_and_does_not_replay(create_donation):
    create_donation()
    seen = []
    with SessionLocal() as db:
        n = jobs.consume_outbox(db, "test", lambda _db, e: seen.append(e.id))
        assert n == len(seen) >= 1
        assert jobs.consume_outbox(db, "test", lambda _db, e: seen.append(e.id)) == 0
    create_donation()
    with SessionLocal() as db:
        assert jobs.consume_outbox(db, "test", lambda _db, e: seen.append(e.id)) == 1
        assert len(seen) == len(set(seen))
        cur = db.get(ConsumerCursor, "test")
        assert cur.last_event_id == max(seen)


def test_consumer_failure_replays_batch(create_donation):
    create_donation()

    def boom(_db, _e):
        raise RuntimeError("handler crashed")

    with SessionLocal() as db:
        with pytest.raises(RuntimeError):
            jobs.consume_outbox(db, "flaky", boom)
        db.rollback()
    with SessionLocal() as db:
        seen = []
        assert jobs.consume_outbox(db, "flaky", lambda _db, e: seen.append(e.id)) >= 1  # nothing was lost


def test_notification_emails_only_when_enabled(client, factory, donor, ngo_user, create_donation, override):
    d = create_donation()
    _accept(client, factory, ngo_user, d)
    with SessionLocal() as db:
        jobs.deliver_notification_emails(db)
    assert mailer.SENT_MESSAGES == []  # off by default

    override("notification_emails", True)
    d2 = create_donation()
    _accept(client, factory, ngo_user, d2)
    with SessionLocal() as db:
        jobs.deliver_notification_emails(db)
    sent = [m for m in mailer.SENT_MESSAGES if m.to == donor.email]
    assert len(sent) == 1 and "Accepted" in sent[0].subject and d2["id"] in sent[0].body


def test_celery_tasks_run_eagerly(create_donation):
    from app import worker

    create_donation(pickup_deadline=iso_in(0.5))
    assert worker.pickup_reminders.run() == 0
    assert worker.expire_overdue.run() == 0
    assert worker.notification_emails.run() >= 0
    assert set(worker.celery_app.conf.beat_schedule) == {"expire-overdue-donations", "pickup-reminders", "notification-emails", "webhooks", "orphan-images"}


def test_limiter_falls_back_to_memory_when_redis_unreachable(override):
    override("redis_url", "redis://127.0.0.1:1/0")  # nothing listens there
    lim = SlidingWindowLimiter(2, 60, name="t-fallback")
    lim.hit("k")
    lim.hit("k")
    with pytest.raises(TooManyRequestsError):
        lim.check("k")


def test_health_reports_redis_state(client, override):
    assert client.get("/api/health").json()["redis"] == "not_configured"
    override("redis_url", "redis://127.0.0.1:1/0")
    body = client.get("/api/health").json()
    assert body["status"] == "healthy" and body["redis"] == "unreachable"
