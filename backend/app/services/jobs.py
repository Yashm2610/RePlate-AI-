"""Background jobs: plain functions taking a DB session, so they run the same
from Celery, from tests, or from a one-off CLI call.

None of these is needed for a donation transaction to succeed: if the worker
is down, expiry still happens lazily on reads, notifications are still in the
inbox, and the outbox simply waits for the consumer to come back.
"""
from __future__ import annotations

import datetime as dt
import logging
from typing import Callable, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import utcnow
from ..mailer import send_mail
from ..models.enums import DonationStatus as S, UserRole
from ..models.models import ConsumerCursor, Donation, DonationRequest, Notification, OutboxEvent, User, new_id
from .expiry import expire_overdue_donations
from .notifications import TOPIC_NOTIFICATION, publish, serialize_notification

logger = logging.getLogger("replate.jobs")

REMINDER_KIND = "reminder"
EMAIL_CONSUMER = "email_notifications"

Handler = Callable[[Session, OutboxEvent], None]


# --------------------------------------------------------------------------- outbox consumption

def consume_outbox(db: Session, consumer: str, handler: Handler, *, batch: int = 200) -> int:
    """Feed new outbox rows to ``handler`` and advance the consumer's cursor.

    The cursor row is locked (``FOR UPDATE`` on PostgreSQL) so two workers never
    process the same batch, and it is committed together with whatever the
    handler wrote: a crash mid-batch replays the batch (at-least-once), so
    handlers must be idempotent.
    """
    cursor = db.execute(
        select(ConsumerCursor).where(ConsumerCursor.name == consumer).with_for_update()
    ).scalar_one_or_none()
    if cursor is None:
        cursor = ConsumerCursor(name=consumer, last_event_id=0)
        db.add(cursor)
        db.flush()
    events = db.execute(
        select(OutboxEvent).where(OutboxEvent.id > cursor.last_event_id).order_by(OutboxEvent.id).limit(batch)
    ).scalars().all()
    for event in events:
        handler(db, event)
        cursor.last_event_id = event.id
    db.commit()
    return len(events)


def email_notification_handler(db: Session, event: OutboxEvent) -> None:
    """Email a copy of each in-app notification (only when NOTIFICATION_EMAILS=true)."""
    if event.topic != TOPIC_NOTIFICATION or not settings.notification_emails:
        return
    user = db.get(User, event.payload.get("user_id"))
    if user is None or not user.is_active or not user.email:
        return
    link = f"{settings.frontend_url}/#/app/donations/{event.payload['donation_id']}" if event.payload.get("donation_id") else settings.frontend_url
    body = f"{event.payload.get('title', '')}\n\n{event.payload.get('body', '')}\n\nOpen: {link}\n"
    send_mail(user.email, f"RePlate: {event.payload.get('title', 'Update')}", body)


def deliver_notification_emails(db: Session) -> int:
    return consume_outbox(db, EMAIL_CONSUMER, email_notification_handler)


# --------------------------------------------------------------------------- scheduled jobs

def run_expiry_sweep(db: Session, now: Optional[dt.datetime] = None) -> list[str]:
    return expire_overdue_donations(db, now=now)


def send_pickup_reminders(db: Session, now: Optional[dt.datetime] = None) -> int:
    """Remind the collecting NGO when a claimed donation's deadline is close.

    Idempotent: at most one reminder per donation (checked against existing
    reminder notifications), so running the job every minute is safe.
    """
    now = now or utcnow()
    horizon = now + dt.timedelta(minutes=settings.reminder_minutes_before_deadline)
    already = select(Notification.donation_id).where(Notification.kind == REMINDER_KIND, Notification.donation_id.is_not(None))
    rows = db.execute(
        select(Donation, DonationRequest.ngo_id)
        .join(DonationRequest, DonationRequest.donation_id == Donation.id)
        .where(
            Donation.status.in_((S.ACCEPTED, S.PICKUP_SCHEDULED)),
            Donation.pickup_deadline > now,
            Donation.pickup_deadline <= horizon,
            Donation.id.not_in(already),
        )
    ).all()
    sent = 0
    for donation, ngo_id in rows:
        staff = db.execute(
            select(User.id).where(User.ngo_id == ngo_id, User.role == UserRole.NGO, User.is_active.is_(True))
        ).scalars().all()
        minutes = max(1, int((donation.pickup_deadline - now).total_seconds() // 60))
        for user_id in staff:
            n = Notification(
                id=new_id("NTF"), user_id=user_id, donation_id=donation.id, kind=REMINDER_KIND,
                title=f"Pickup due soon: {donation.food_name}"[:160],
                body=f"The pickup deadline is in about {minutes} minutes ({donation.pickup_location}).",
                created_at=now,
            )
            db.add(n)
            publish(db, TOPIC_NOTIFICATION, {"user_id": user_id, **serialize_notification(n)})
            sent += 1
    if sent:
        db.commit()
        logger.info("Sent %d pickup reminder(s)", sent)
    return sent


def cleanup_orphan_images(db: Session) -> int:
    from .images import cleanup_orphans

    return cleanup_orphans(db)
