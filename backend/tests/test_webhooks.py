"""Phase 7: signed outbound webhooks fed by the outbox."""
import datetime as dt
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from sqlalchemy import select

from app import redis_client
from app.config import settings
from app.database import SessionLocal
from app.models.enums import UserRole
from app.models.models import WebhookDelivery
from app.services import webhooks as wh

SECRET = "s3cret-for-webhook-tests"
UTC = dt.timezone.utc


@pytest.fixture
def configure():
    saved = {}

    def _set(**values):
        for name, value in values.items():
            saved.setdefault(name, getattr(settings, name))
            object.__setattr__(settings, name, value)

    yield _set
    for name, value in saved.items():
        object.__setattr__(settings, name, value)
    redis_client.reset()


def _deliveries():
    with SessionLocal() as s:
        return s.execute(select(WebhookDelivery).order_by(WebhookDelivery.id)).scalars().all()


def test_signature_roundtrip_and_tamper_and_replay():
    body = b'{"a":1}'
    header = wh.sign(SECRET, body, 1_700_000_000)
    assert wh.verify(SECRET, body, header, now=1_700_000_010)
    assert not wh.verify(SECRET, b'{"a":2}', header, now=1_700_000_010)  # tampered body
    assert not wh.verify("other-secret-value", body, header, now=1_700_000_010)
    assert not wh.verify(SECRET, body, header, now=1_700_000_000 + 3600)  # stale → replay rejected
    assert not wh.verify(SECRET, body, "garbage")


def test_disabled_without_urls(create_donation):
    create_donation()
    with SessionLocal() as db:
        assert wh.enqueue_new_events(db) == 0
    assert _deliveries() == []


def test_enqueue_filters_topics_and_never_duplicates(client, factory, ngo_user, create_donation, configure):
    configure(webhook_urls=("https://a.example/hook", "https://b.example/hook"), webhook_secret=SECRET)
    d = create_donation()
    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    with SessionLocal() as db:
        wh.enqueue_new_events(db)
    rows = _deliveries()
    # created + accepted (donation.changed) × 2 URLs; notification.created is not forwarded
    assert len(rows) == 4 and {r.topic for r in rows} == {"donation.changed"}

    with SessionLocal() as db:  # replay the consumer from scratch: unique (event, url) keeps one row each
        from app.models.models import ConsumerCursor
        db.get(ConsumerCursor, wh.CONSUMER).last_event_id = 0
        db.commit()
        wh.enqueue_new_events(db)
    assert len(_deliveries()) == 4


def test_retry_backoff_then_success_and_permanent_failure(create_donation, configure):
    configure(webhook_urls=("https://a.example/hook",), webhook_secret=SECRET, webhook_max_attempts=3)
    create_donation()
    calls = []

    def flaky(url, body, headers):
        calls.append(headers)
        return 503 if len(calls) == 1 else 200

    with SessionLocal() as db:
        wh.enqueue_new_events(db)
        now = dt.datetime.now(UTC)
        assert wh.deliver_due(db, now=now, post=flaky) == {"sent": 0, "retry": 1, "failed": 0}
        assert wh.deliver_due(db, now=now, post=flaky) == {"sent": 0, "retry": 0, "failed": 0}  # not due yet
        later = now + dt.timedelta(seconds=wh.backoff_seconds(1) + 1)
        assert wh.deliver_due(db, now=later, post=flaky) == {"sent": 1, "retry": 0, "failed": 0}
    row = _deliveries()[0]
    assert row.status == "sent" and row.attempts == 2
    assert calls[0]["X-RePlate-Event-Id"] == str(row.event_id)

    create_donation()

    def down(url, body, headers):
        raise ConnectionError("refused")

    with SessionLocal() as db:
        wh.enqueue_new_events(db)
        t = dt.datetime.now(UTC)
        for _ in range(3):
            wh.deliver_due(db, now=t, post=down)
            t += dt.timedelta(hours=2)
    failed = _deliveries()[-1]
    assert failed.status == "failed" and failed.attempts == 3 and "refused" in failed.last_error


def test_real_http_delivery_is_verifiable(create_donation, configure):
    received = []

    class Receiver(BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            received.append(({k.lower(): v for k, v in self.headers.items()}, body))
            self.send_response(204)
            self.end_headers()

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Receiver)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        configure(webhook_urls=(f"http://127.0.0.1:{server.server_port}/hook",), webhook_secret=SECRET)
        d = create_donation()
        with SessionLocal() as db:
            wh.enqueue_new_events(db)
            assert wh.deliver_due(db)["sent"] == 1
    finally:
        server.shutdown()
    headers, body = received[0]
    assert wh.verify(SECRET, body, headers["x-replate-signature"])
    payload = json.loads(body)
    assert payload["topic"] == "donation.changed" and payload["data"]["donation_id"] == d["id"]
    assert "donor_id" in payload["data"] and "email" not in body.decode()


def test_admin_can_list_deliveries(client, factory, admin, donor, create_donation, configure):
    configure(webhook_urls=("https://a.example/hook",), webhook_secret=SECRET)
    create_donation()
    with SessionLocal() as db:
        wh.enqueue_new_events(db)
    assert client.get("/api/admin/webhooks/deliveries", headers=factory.headers(donor)).status_code == 403
    rows = client.get("/api/admin/webhooks/deliveries?status=pending", headers=factory.headers(admin)).json()
    assert len(rows) == 1 and rows[0]["url"] == "https://a.example/hook"
