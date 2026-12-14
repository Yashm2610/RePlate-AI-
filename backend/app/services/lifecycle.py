"""Donation lifecycle state machine.

    available ──accept──► accepted ──schedule──► pickup_scheduled
        │                    │  └──────collect──────┐     │
        │                    ▼                      ▼     ▼
        ├──► cancelled ◄─────┴───────────────── collected ──complete──► completed
        └──► expired   ◄── (automatic, see services.expiry)

Guarantees:
* Only transitions listed in ``TRANSITIONS`` are possible, and only for the
  roles allowed to make them.
* Every status write is a compare-and-set (``UPDATE ... WHERE status = :expected``),
  so two NGOs racing to claim the same donation cannot both win, on SQLite or
  PostgreSQL, without needing row locks.
* Each operation is one transaction: the status change, the claim/rescue
  record and the audit event commit together or not at all.
"""
from __future__ import annotations

import datetime as dt
import logging
from typing import Optional

from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import set_committed_value

from ..config import settings
from ..database import utcnow
from ..exceptions import (
    ConflictError,
    DomainValidationError,
    ForbiddenError,
    InvalidTransitionError,
    NotFoundError,
)
from ..models.enums import DonationStatus as S, NGOAvailability, UserRole
from ..models.models import NGO, Donation, DonationRequest, DonationStatusEvent, RescueRecord, User
from ..policy import CO2E_KG_PER_KG_FOOD, DEADLINE_SKEW_SECONDS, to_kg
from .donations import get_donation

logger = logging.getLogger("replate.lifecycle")

TRANSITIONS: dict[S, frozenset[S]] = {
    S.AVAILABLE: frozenset({S.ACCEPTED, S.CANCELLED, S.EXPIRED}),
    S.ACCEPTED: frozenset({S.PICKUP_SCHEDULED, S.COLLECTED, S.CANCELLED, S.EXPIRED}),
    S.PICKUP_SCHEDULED: frozenset({S.COLLECTED, S.CANCELLED, S.EXPIRED}),
    S.COLLECTED: frozenset({S.COMPLETED}),
    S.COMPLETED: frozenset(),
    S.CANCELLED: frozenset(),
    S.EXPIRED: frozenset(),
}


def allowed_targets(status: S) -> list[str]:
    return sorted(t.value for t in TRANSITIONS[status])


# --------------------------------------------------------------------------- primitives

def record_event(
    db: Session, donation_id: str, from_status: Optional[S], to_status: S, actor: Optional[User], note: str = ""
) -> None:
    db.add(
        DonationStatusEvent(
            donation_id=donation_id,
            from_status=from_status,
            to_status=to_status,
            actor_user_id=actor.id if actor else None,
            note=note[:255],
        )
    )


def compare_and_set_status(
    db: Session, donation: Donation, expected: S, target: S, *, extra_where=None, raise_on_conflict: bool = True
) -> bool:
    """Atomically move ``donation`` from ``expected`` to ``target``."""
    now = utcnow()
    stmt = update(Donation).where(Donation.id == donation.id, Donation.status == expected)
    if extra_where is not None:
        stmt = stmt.where(extra_where)
    result = db.execute(stmt.values(status=target, updated_at=now).execution_options(synchronize_session=False))
    if result.rowcount != 1:
        if raise_on_conflict:
            raise ConflictError(
                "The donation was changed by someone else. Reload it and try again.", code="concurrent_update"
            )
        return False
    # Reflect the committed-to-be value without marking the instance dirty again.
    set_committed_value(donation, "status", target)
    set_committed_value(donation, "updated_at", now)
    return True


def _commit(db: Session, conflict_message: str) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ConflictError(conflict_message, code="integrity_conflict")


# --------------------------------------------------------------------------- authorization

def _assert_claim_actor(user: User, donation: Donation) -> None:
    """Admins, or staff of the NGO that holds the claim."""
    if user.role == UserRole.ADMIN:
        return
    if user.role == UserRole.NGO and donation.claim is not None and donation.claim.ngo_id == user.ngo_id:
        return
    raise ForbiddenError("Only the NGO that accepted this donation (or an admin) can update its rescue.", code="not_claim_owner")


def _assert_donation_owner(user: User, donation: Donation) -> None:
    if user.role == UserRole.ADMIN:
        return
    if user.role == UserRole.DONOR and donation.donor_id == user.id:
        return
    raise ForbiddenError("Only the donor who posted this donation (or an admin) can do this.", code="not_donation_owner")


# --------------------------------------------------------------------------- operations

def claim_donation(db: Session, donation_id: str, user: User, requested_ngo_id: Optional[str] = None) -> Donation:
    if user.role == UserRole.NGO:
        if requested_ngo_id and requested_ngo_id != user.ngo_id:
            raise ForbiddenError("NGO staff can only accept donations for their own NGO.", code="ngo_mismatch")
        ngo_id = user.ngo_id
    elif user.role == UserRole.ADMIN:
        if not requested_ngo_id:
            raise DomainValidationError("Admins must specify ngo_id when accepting on behalf of an NGO.")
        ngo_id = requested_ngo_id
    else:
        raise ForbiddenError("Only NGO accounts can accept donations.", code="insufficient_role")

    donation = get_donation(db, donation_id)
    ngo = db.get(NGO, ngo_id)
    if ngo is None:
        raise NotFoundError(f"NGO '{ngo_id}' not found.")
    if not ngo.is_verified:
        raise ForbiddenError("This NGO must be verified by an administrator before accepting donations.", code="ngo_not_verified")
    if ngo.availability == NGOAvailability.OFF_DUTY:
        raise ConflictError("This NGO is marked off-duty. Set availability to active before accepting.", code="ngo_off_duty")
    if donation.status != S.AVAILABLE:
        raise InvalidTransitionError(
            f"Donation cannot be accepted because current status is '{donation.status.value}'."
        )

    now = utcnow()
    if donation.pickup_deadline <= now:
        compare_and_set_status(db, donation, S.AVAILABLE, S.EXPIRED, raise_on_conflict=False)
        record_event(db, donation.id, S.AVAILABLE, S.EXPIRED, None, "Automatically expired: pickup deadline passed")
        db.commit()
        raise ConflictError("The pickup deadline for this donation has passed.", code="donation_expired")

    won = compare_and_set_status(
        db, donation, S.AVAILABLE, S.ACCEPTED, extra_where=Donation.pickup_deadline > now, raise_on_conflict=False
    )
    if not won:
        db.rollback()
        raise ConflictError("This donation was just accepted by another NGO.", code="already_claimed")

    db.add(
        DonationRequest(
            donation_id=donation.id,
            ngo_id=ngo.id,
            claimed_by_user_id=user.id,
            fleet_assigned=ngo.fleet_assigned or None,
        )
    )
    record_event(db, donation.id, S.AVAILABLE, S.ACCEPTED, user, f"Accepted by {ngo.name}")
    _commit(db, "This donation was just accepted by another NGO.")
    logger.info("Donation %s accepted by %s (user %s)", donation.id, ngo.id, user.id)
    return get_donation(db, donation.id)


def schedule_pickup(
    db: Session, donation_id: str, user: User, pickup_time: dt.datetime, fleet_assigned: Optional[str]
) -> Donation:
    donation = get_donation(db, donation_id)
    if donation.status not in (S.ACCEPTED, S.PICKUP_SCHEDULED):
        raise InvalidTransitionError(
            f"Cannot schedule pickup for donation in '{donation.status.value}' state. It must be accepted by an NGO first."
        )
    _assert_claim_actor(user, donation)

    now = utcnow()
    if (pickup_time - now).total_seconds() < -DEADLINE_SKEW_SECONDS:
        raise DomainValidationError("Pickup time must be in the future.")
    if pickup_time > donation.pickup_deadline:
        raise DomainValidationError("Pickup time must be on or before the donation's pickup deadline.")

    previous = donation.status
    if previous == S.ACCEPTED:
        compare_and_set_status(db, donation, S.ACCEPTED, S.PICKUP_SCHEDULED)
    claim = donation.claim
    claim.pickup_time = pickup_time
    if fleet_assigned:
        claim.fleet_assigned = fleet_assigned
    note = f"Pickup {'rescheduled' if previous == S.PICKUP_SCHEDULED else 'scheduled'} for {pickup_time.isoformat()}"
    record_event(db, donation.id, previous, S.PICKUP_SCHEDULED, user, note)
    _commit(db, "Could not schedule pickup due to a conflicting update.")
    return get_donation(db, donation.id)


def transition(db: Session, donation_id: str, user: User, target: S, note: str = "") -> Donation:
    """Generic status change used by the status, complete and cancel endpoints."""
    donation = get_donation(db, donation_id)
    current = donation.status

    if target == current:
        return donation  # idempotent: repeating the last step is harmless
    if target == S.ACCEPTED:
        return claim_donation(db, donation_id, user)  # keeps legacy "advance to accepted" working
    if target not in TRANSITIONS[current]:
        raise InvalidTransitionError(
            f"Invalid status transition from '{current.value}' to '{target.value}'. Allowed: {allowed_targets(current)}"
        )

    if target == S.CANCELLED:
        _assert_donation_owner(user, donation)
    elif target == S.EXPIRED:
        if user.role != UserRole.ADMIN:
            raise ForbiddenError("Expiry is applied automatically; only admins can expire a donation manually.")
    else:  # pickup_scheduled, collected, completed
        _assert_claim_actor(user, donation)

    compare_and_set_status(db, donation, current, target)

    if target == S.COMPLETED:
        claim = donation.claim
        if claim is None:  # unreachable via TRANSITIONS, kept as a guard for legacy data
            raise ConflictError("Cannot complete a donation that no NGO accepted.")
        kg = to_kg(donation.quantity, donation.unit)
        db.add(
            RescueRecord(
                donation_id=donation.id,
                ngo_id=claim.ngo_id,
                quantity_rescued=donation.quantity,
                food_rescued_kg=kg,
                meals_rescued=donation.estimated_meals,
                carbon_saved_kg=round(kg * CO2E_KG_PER_KG_FOOD, 1),
            )
        )

    record_event(db, donation.id, current, target, user, note)
    _commit(db, "The status change conflicts with existing records.")
    logger.info("Donation %s: %s -> %s by %s", donation.id, current.value, target.value, user.id)
    return get_donation(db, donation.id)


def claimed_expiry_cutoff(now: dt.datetime) -> dt.datetime:
    return now - dt.timedelta(minutes=settings.claimed_expiry_grace_minutes)
