"""In-app notifications and the transactional outbox.

Everything here only *adds rows to the caller's session*; the caller commits
them together with the donation change. That is the outbox guarantee: a
notification or real-time event exists if and only if the change committed,
and no donation transaction ever waits on a socket, Redis or a worker.
"""
from __future__ import annotations

import datetime as dt
from typing import Iterable, Optional

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from ..database import utcnow
from ..exceptions import NotFoundError
from ..models.enums import DonationStatus as S, UserRole
from ..models.models import Donation, DonationRequest, Notification, OutboxEvent, User, new_id

TOPIC_DONATION_CHANGED = "donation.changed"
TOPIC_NOTIFICATION = "notification.created"

# Headline per new status, from the recipient's point of view. ``{title}`` is the donation title.
HEADLINES: dict[S, str] = {
    S.MATCHED: "New offer: {title}",
    S.AVAILABLE: "Offer closed: {title}",
    S.ACCEPTED: "Accepted: {title}",
    S.PICKUP_SCHEDULED: "Pickup scheduled: {title}",
    S.PICKED_UP: "Picked up: {title}",
    S.DELIVERED: "Delivered: {title}",
    S.REJECTED: "Refused at pickup: {title}",
    S.CANCELLED: "Cancelled: {title}",
    S.EXPIRED: "Expired: {title}",
}


def serialize_notification(n: Notification) -> dict:
    return {
        "id": n.id,
        "donation_id": n.donation_id,
        "kind": n.kind,
        "title": n.title,
        "body": n.body,
        "created_at": n.created_at,
        "read_at": n.read_at,
    }


def _json_safe(data: dict) -> dict:
    return {k: (v.isoformat().replace("+00:00", "Z") if isinstance(v, dt.datetime) else v) for k, v in data.items()}


def publish(db: Session, topic: str, payload: dict) -> None:
    db.add(OutboxEvent(topic=topic, payload=_json_safe(payload), created_at=utcnow()))


def publish_donation_changed(db: Session, donation: Donation, change: str) -> None:
    """Tell every connected client a donation changed so lists and pages refresh."""
    publish(db, TOPIC_DONATION_CHANGED, {
        "donation_id": donation.id,
        "status": donation.status.value,
        "change": change,
        "donor_id": donation.donor_id,
    })


def _involved_ngo_ids(db: Session, donation: Donation, extra: Iterable[str]) -> set[str]:
    ids = {i for i in extra if i}
    if donation.matched_ngo_id:
        ids.add(donation.matched_ngo_id)
    claim_ngo = db.execute(
        select(DonationRequest.ngo_id).where(DonationRequest.donation_id == donation.id)
    ).scalar_one_or_none()
    if claim_ngo:
        ids.add(claim_ngo)
    return ids


def notify_status_change(
    db: Session,
    donation: Donation,
    from_status: Optional[S],
    to_status: S,
    actor: Optional[User],
    note: str,
    ngo_ids: Iterable[str] = (),
) -> None:
    """Notify the donor and the staff of every NGO involved, except the person who acted."""
    recipients: set[str] = {donation.donor_id}
    ngo_set = _involved_ngo_ids(db, donation, ngo_ids)
    if ngo_set:
        staff = db.execute(
            select(User.id).where(User.ngo_id.in_(ngo_set), User.role == UserRole.NGO, User.is_active.is_(True))
        ).scalars()
        recipients.update(staff)
    if actor is not None:
        recipients.discard(actor.id)

    title = HEADLINES.get(to_status, "Update: {title}").format(title=donation.food_name)[:160]
    now = utcnow()
    for user_id in sorted(recipients):
        n = Notification(
            id=new_id("NTF"), user_id=user_id, donation_id=donation.id,
            kind=to_status.value, title=title, body=(note or "")[:500], created_at=now,
        )
        db.add(n)
        publish(db, TOPIC_NOTIFICATION, {"user_id": user_id, **serialize_notification(n)})
    publish(db, TOPIC_DONATION_CHANGED, {
        "donation_id": donation.id,
        "status": to_status.value,
        "from_status": from_status.value if from_status else None,
        "change": "status",
        "donor_id": donation.donor_id,
    })


# --------------------------------------------------------------------------- inbox

def list_notifications(db: Session, user: User, *, unread_only: bool, limit: int) -> tuple[list[Notification], int]:
    stmt = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        stmt = stmt.where(Notification.read_at.is_(None))
    items = db.execute(stmt.order_by(Notification.created_at.desc(), Notification.id).limit(limit)).scalars().all()
    unread = db.execute(
        select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))
    ).scalar_one()
    return list(items), unread


def mark_read(db: Session, user: User, notification_id: str) -> Notification:
    n = db.get(Notification, notification_id)
    if n is None or n.user_id != user.id:
        raise NotFoundError("Notification not found.")
    if n.read_at is None:
        n.read_at = utcnow()
        db.commit()
    return n


def mark_all_read(db: Session, user: User) -> int:
    result = db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        .values(read_at=utcnow())
    )
    db.commit()
    return result.rowcount or 0


def prune_outbox(db: Session, older_than: dt.datetime) -> int:
    result = db.execute(delete(OutboxEvent).where(OutboxEvent.created_at < older_than))
    db.commit()
    return result.rowcount or 0
