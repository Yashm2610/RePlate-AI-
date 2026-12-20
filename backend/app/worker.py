"""Celery worker and beat schedule.

Run (Redis must be reachable at REDIS_URL / CELERY_BROKER_URL)::

    celery -A app.worker worker --loglevel=info          # add --pool=solo on Windows
    celery -A app.worker beat --loglevel=info

The tasks are thin wrappers over ``app.services.jobs``; every one is safe to
run repeatedly or concurrently. The API never enqueues work it depends on: if
the worker or Redis is down, donations keep working (expiry also happens on
reads) and the outbox is processed once the worker is back.
"""
from __future__ import annotations

import os
import sys

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from celery import Celery  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.services import jobs  # noqa: E402

celery_app = Celery("replate", broker=settings.celery_broker_url or "memory://")
celery_app.conf.update(
    task_ignore_result=True,
    task_acks_late=True,  # a task killed mid-run is redelivered (jobs are idempotent)
    worker_prefetch_multiplier=1,
    timezone="UTC",
    enable_utc=True,
    broker_connection_retry_on_startup=True,
    beat_schedule={
        "expire-overdue-donations": {"task": "replate.expire_overdue", "schedule": 60.0},
        "pickup-reminders": {"task": "replate.pickup_reminders", "schedule": 60.0},
        "notification-emails": {"task": "replate.notification_emails", "schedule": 15.0},
        "webhooks": {"task": "replate.webhooks", "schedule": 15.0},
        "orphan-images": {"task": "replate.orphan_images", "schedule": 3600.0},
    },
)


@celery_app.task(name="replate.expire_overdue")
def expire_overdue() -> int:
    with SessionLocal() as db:
        return len(jobs.run_expiry_sweep(db))


@celery_app.task(name="replate.pickup_reminders")
def pickup_reminders() -> int:
    with SessionLocal() as db:
        return jobs.send_pickup_reminders(db)


@celery_app.task(name="replate.notification_emails")
def notification_emails() -> int:
    with SessionLocal() as db:
        return jobs.deliver_notification_emails(db)


@celery_app.task(name="replate.webhooks")
def webhooks() -> dict:
    from app.services import webhooks as wh

    with SessionLocal() as db:
        queued = wh.enqueue_new_events(db)
        result = wh.deliver_due(db)
        return {"queued": queued, **result}


@celery_app.task(name="replate.orphan_images")
def orphan_images() -> int:
    with SessionLocal() as db:
        return jobs.cleanup_orphan_images(db)
