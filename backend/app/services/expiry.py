"""Food expiry management.

Rules:
* ``available`` and ``matched`` donations expire the moment their pickup deadline passes.
* ``accepted`` / ``pickup_scheduled`` donations expire once the deadline plus a
  grace period (``CLAIMED_EXPIRY_GRACE_MINUTES``, default 30) has passed, which
  covers a driver who is already on site when the deadline ticks over.
* ``picked_up`` food is in the NGO's custody and never auto-expires.

Design: there is no background scheduler. A sweep runs lazily before reads that
expose donation state (list, detail, stats) and before a claim, and admins can
trigger one explicitly. One indexed ``SELECT`` on (status, pickup_deadline)
makes it cheap, and it stays correct on hosts that sleep idle processes (Render
free tier), where an in-process timer would silently stop.
"""
from __future__ import annotations

import datetime as dt
import logging
from typing import Optional

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from ..database import utcnow
from ..models.enums import CLAIMED_STATUSES, OPEN_STATUSES, DonationStatus
from ..models.models import Donation, User
from .lifecycle import claimed_expiry_cutoff, compare_and_set_status, record_event

logger = logging.getLogger("replate.expiry")

EXPIRY_NOTE = "Automatically expired: pickup deadline passed"


def find_overdue(db: Session, now: dt.datetime) -> list[Donation]:
    stmt = select(Donation).where(
        or_(
            and_(Donation.status.in_(OPEN_STATUSES), Donation.pickup_deadline <= now),
            and_(Donation.status.in_(CLAIMED_STATUSES), Donation.pickup_deadline <= claimed_expiry_cutoff(now)),
        )
    )
    return list(db.execute(stmt).scalars().all())


def expire_overdue_donations(db: Session, now: Optional[dt.datetime] = None, actor: Optional[User] = None) -> list[str]:
    """Expire every overdue donation in one transaction. Returns the expired ids."""
    now = now or utcnow()
    expired: list[str] = []
    for donation in find_overdue(db, now):
        previous = donation.status
        # Skip silently if another request moved it concurrently.
        if compare_and_set_status(db, donation, previous, DonationStatus.EXPIRED, raise_on_conflict=False):
            record_event(db, donation.id, previous, DonationStatus.EXPIRED, actor, EXPIRY_NOTE)
            expired.append(donation.id)
    if expired:
        db.commit()
        logger.info("Expired %d overdue donation(s): %s", len(expired), ", ".join(expired))
    return expired
