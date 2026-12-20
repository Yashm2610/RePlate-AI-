"""Signed outbound webhooks (for n8n or any automation tool).

Pipeline (run by the Celery worker every 15 s)::

    outbox_events ──consume_outbox("webhooks")──▶ webhook_deliveries (one row per event × URL)
    webhook_deliveries (due) ──POST, signed──▶ WEBHOOK_URLS, retried with exponential backoff

Each request carries::

    X-RePlate-Event-Id:   <outbox id>     receivers dedupe on this (delivery is at-least-once)
    X-RePlate-Event:      <topic>
    X-RePlate-Signature:  t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>

Receivers should recompute the HMAC over the raw body, compare in constant time
and reject timestamps older than ~5 minutes (replay protection).

Only ``WEBHOOK_TOPICS`` are forwarded (default: ``donation.changed``, which has
no personal data). URLs and the secret come from the environment, never from users.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import json
import logging
import time
import urllib.error
import urllib.request
from typing import Optional

from sqlalchemy import select
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.orm import Session

from ..config import settings
from ..database import utcnow
from ..models.models import OutboxEvent, WebhookDelivery
from .jobs import consume_outbox

logger = logging.getLogger("replate.webhooks")

CONSUMER = "webhooks"
TIMEOUT_SECONDS = 5
BASE_BACKOFF_SECONDS = 30
MAX_BACKOFF_SECONDS = 3600


def sign(secret: str, body: bytes, timestamp: int) -> str:
    mac = hmac.new(secret.encode(), f"{timestamp}.".encode() + body, hashlib.sha256).hexdigest()
    return f"t={timestamp},v1={mac}"


def verify(secret: str, body: bytes, header: str, *, tolerance: int = 300, now: Optional[int] = None) -> bool:
    """Reference verifier (also documents the scheme for receivers)."""
    try:
        parts = dict(p.split("=", 1) for p in header.split(","))
        ts = int(parts["t"])
    except (ValueError, KeyError):
        return False
    if abs((now or int(time.time())) - ts) > tolerance:
        return False
    return hmac.compare_digest(sign(secret, body, ts), f"t={ts},v1={parts.get('v1', '')}")


def _insert_ignore_duplicates(db: Session, values: dict) -> None:
    dialect = db.get_bind().dialect.name
    table = WebhookDelivery.__table__
    if dialect == "postgresql":
        stmt = postgresql.insert(table).values(**values).on_conflict_do_nothing(index_elements=["event_id", "url"])
    elif dialect == "sqlite":
        stmt = sqlite.insert(table).values(**values).on_conflict_do_nothing()
    else:  # pragma: no cover
        if db.execute(select(WebhookDelivery.id).where(
            WebhookDelivery.event_id == values["event_id"], WebhookDelivery.url == values["url"]
        )).first():
            return
        stmt = table.insert().values(**values)
    db.execute(stmt)


def _enqueue_handler(db: Session, event: OutboxEvent) -> None:
    if event.topic not in settings.webhook_topics:
        return
    now = utcnow()
    for url in settings.webhook_urls:
        _insert_ignore_duplicates(db, {
            "event_id": event.id, "topic": event.topic, "url": url, "payload": event.payload,
            "status": "pending", "attempts": 0, "next_attempt_at": now, "last_error": "", "created_at": now,
        })


def enqueue_new_events(db: Session) -> int:
    if not settings.webhook_urls:
        return 0
    return consume_outbox(db, CONSUMER, _enqueue_handler)


def _post(url: str, body: bytes, headers: dict) -> int:
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as resp:  # noqa: S310 - operator-configured URL
        return resp.status


def backoff_seconds(attempts: int) -> int:
    return min(MAX_BACKOFF_SECONDS, BASE_BACKOFF_SECONDS * 2 ** max(0, attempts - 1))


def deliver_due(db: Session, *, now: Optional[dt.datetime] = None, limit: int = 50, post=_post) -> dict:
    """Send due deliveries. 2xx → sent; anything else → retry later, failed after max attempts."""
    now = now or utcnow()
    due = db.execute(
        select(WebhookDelivery)
        .where(WebhookDelivery.status == "pending", WebhookDelivery.next_attempt_at <= now)
        .order_by(WebhookDelivery.id)
        .limit(limit)
        .with_for_update(skip_locked=True)
    ).scalars().all()
    result = {"sent": 0, "retry": 0, "failed": 0}
    for d in due:
        body = json.dumps(
            {"id": d.event_id, "topic": d.topic, "created_at": d.created_at.isoformat().replace("+00:00", "Z"), "data": d.payload},
            separators=(",", ":"), sort_keys=True,
        ).encode()
        headers = {
            "Content-Type": "application/json",
            "User-Agent": "RePlate-Webhooks/1.0",
            "X-RePlate-Event-Id": str(d.event_id),
            "X-RePlate-Event": d.topic,
            "X-RePlate-Signature": sign(settings.webhook_secret, body, int(time.time())),
        }
        d.attempts += 1
        code: Optional[int] = None
        error = ""
        try:
            code = post(d.url, body, headers)
        except urllib.error.HTTPError as exc:
            code, error = exc.code, f"HTTP {exc.code}"
        except Exception as exc:  # noqa: BLE001 - network errors are retried
            error = f"{type(exc).__name__}: {exc}"[:300]
        d.last_status_code = code
        if code is not None and 200 <= code < 300:
            d.status, d.sent_at, d.last_error = "sent", now, ""
            result["sent"] += 1
        elif d.attempts >= settings.webhook_max_attempts:
            d.status, d.last_error = "failed", error or f"HTTP {code}"
            result["failed"] += 1
            logger.warning("Webhook %s to %s failed permanently: %s", d.event_id, d.url, d.last_error)
        else:
            d.last_error = error or f"HTTP {code}"
            d.next_attempt_at = now + dt.timedelta(seconds=backoff_seconds(d.attempts))
            result["retry"] += 1
    db.commit()
    return result
