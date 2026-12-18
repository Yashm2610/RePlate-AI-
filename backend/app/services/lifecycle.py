"""Donation lifecycle state machine.

    available ──offer──► matched ──decline──► available
        │                   │
        └──accept──► accepted ◄──accept──┘
                        │ ──schedule──► pickup_scheduled
                        ▼                    ▼
              pickup inspection (human): passed → picked_up ──deliver──► delivered
                                         failed → rejected
    available / matched / accepted / pickup_scheduled ──► cancelled | expired (automatic)

    Pre-v2 names stay accepted on input: collected = picked_up, completed = delivered.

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
from typing import Iterable, Optional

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
from ..models.enums import SafetyCheckStage
from ..models.models import NGO, Donation, DonationRequest, DonationStatusEvent, FoodSafetyCheck, RescueRecord, User
from ..policy import CO2E_KG_PER_KG_FOOD, DEADLINE_SKEW_SECONDS, to_kg
from .donations import get_donation
from .notifications import notify_status_change

logger = logging.getLogger("replate.lifecycle")

TRANSITIONS: dict[S, frozenset[S]] = {
    S.AVAILABLE: frozenset({S.MATCHED, S.ACCEPTED, S.CANCELLED, S.EXPIRED}),
    S.MATCHED: frozenset({S.AVAILABLE, S.ACCEPTED, S.CANCELLED, S.EXPIRED}),
    S.ACCEPTED: frozenset({S.PICKUP_SCHEDULED, S.PICKED_UP, S.REJECTED, S.CANCELLED, S.EXPIRED}),
    S.PICKUP_SCHEDULED: frozenset({S.PICKED_UP, S.REJECTED, S.CANCELLED, S.EXPIRED}),
    S.PICKED_UP: frozenset({S.DELIVERED}),
    S.DELIVERED: frozenset(),
    S.REJECTED: frozenset(),
    S.CANCELLED: frozenset(),
    S.EXPIRED: frozenset(),
}

# Targets that need their own endpoint because they carry extra data.
DEDICATED_ENDPOINT = {
    S.MATCHED: "POST /donations/{id}/offer",
    S.AVAILABLE: "POST /donations/{id}/decline",
    S.REJECTED: "POST /donations/{id}/pickup with a failed inspection",
}


def allowed_targets(status: S) -> list[str]:
    return sorted(t.value for t in TRANSITIONS[status])


# --------------------------------------------------------------------------- primitives

def record_event(
    db: Session,
    donation_id: str,
    from_status: Optional[S],
    to_status: S,
    actor: Optional[User],
    note: str = "",
    notify_ngo_ids: Iterable[str] = (),
) -> None:
    """Append the audit event and, in the same transaction, the notifications and
    outbox rows describing it (see services/notifications.py)."""
    donation = db.get(Donation, donation_id)
    if donation is not None:
        notify_status_change(db, donation, from_status, to_status, actor, note, notify_ngo_ids)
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
    current = donation.status
    if current not in (S.AVAILABLE, S.MATCHED):
        raise InvalidTransitionError(
            f"Donation cannot be accepted because current status is '{current.value}'."
        )
    if current == S.MATCHED and donation.matched_ngo_id != ngo.id:
        raise ConflictError("This donation is currently offered to another NGO.", code="offered_to_other_ngo")

    now = utcnow()
    if donation.pickup_deadline <= now:
        compare_and_set_status(db, donation, current, S.EXPIRED, raise_on_conflict=False)
        record_event(db, donation.id, current, S.EXPIRED, None, "Automatically expired: pickup deadline passed")
        db.commit()
        raise ConflictError("The pickup deadline for this donation has passed.", code="donation_expired")

    won = compare_and_set_status(
        db, donation, current, S.ACCEPTED, extra_where=Donation.pickup_deadline > now, raise_on_conflict=False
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
    donation.matched_ngo_id = None
    donation.matched_at = None
    record_event(db, donation.id, current, S.ACCEPTED, user, f"Accepted by {ngo.name}", notify_ngo_ids=[ngo.id])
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
    if target in DEDICATED_ENDPOINT and target in TRANSITIONS[current]:
        raise DomainValidationError(f"Use {DEDICATED_ENDPOINT[target]} for this change.")
    if target not in TRANSITIONS[current]:
        raise InvalidTransitionError(
            f"Invalid status transition from '{current.value}' to '{target.value}'. Allowed: {allowed_targets(current)}"
        )

    if target == S.CANCELLED:
        _assert_donation_owner(user, donation)
    elif target == S.EXPIRED:
        if user.role != UserRole.ADMIN:
            raise ForbiddenError("Expiry is applied automatically; only admins can expire a donation manually.")
    else:  # pickup_scheduled, picked_up, delivered
        _assert_claim_actor(user, donation)

    compare_and_set_status(db, donation, current, target)
    if target == S.CANCELLED:
        donation.matched_ngo_id = None
    if target == S.DELIVERED:
        _write_rescue_record(donation, None)
        db.add(donation.rescue_record)
    if target == S.PICKED_UP and not note:
        note = "Marked picked up without a recorded inspection"

    record_event(db, donation.id, current, target, user, note)
    _commit(db, "The status change conflicts with existing records.")
    logger.info("Donation %s: %s -> %s by %s", donation.id, current.value, target.value, user.id)
    return get_donation(db, donation.id)


def _write_rescue_record(donation: Donation, recipients_served: Optional[int]) -> None:
    claim = donation.claim
    if claim is None:  # unreachable via TRANSITIONS, kept as a guard for legacy data
        raise ConflictError("Cannot deliver a donation that no NGO accepted.")
    kg = to_kg(donation.quantity, donation.unit)
    donation.rescue_record = RescueRecord(
        donation_id=donation.id,
        ngo_id=claim.ngo_id,
        quantity_rescued=donation.quantity,
        food_rescued_kg=kg,
        meals_rescued=donation.estimated_meals,
        carbon_saved_kg=round(kg * CO2E_KG_PER_KG_FOOD, 1),
        recipients_served=recipients_served,
    )


# --------------------------------------------------------------------------- v2 operations

def offer_to_ngo(db: Session, donation_id: str, user: User, ngo_id: str) -> Donation:
    """Donor or admin offers an available donation to one NGO (status → matched)."""
    donation = get_donation(db, donation_id)
    _assert_donation_owner(user, donation)
    if donation.status != S.AVAILABLE:
        raise InvalidTransitionError(f"Only available donations can be offered; status is '{donation.status.value}'.")
    ngo = db.get(NGO, ngo_id)
    if ngo is None:
        raise NotFoundError(f"NGO '{ngo_id}' not found.")
    if not ngo.is_verified:
        raise ForbiddenError("Donations can only be offered to verified NGOs.", code="ngo_not_verified")
    if ngo.availability == NGOAvailability.OFF_DUTY:
        raise ConflictError("This NGO is off-duty right now.", code="ngo_off_duty")
    if donation.pickup_deadline <= utcnow():
        raise ConflictError("The pickup deadline for this donation has passed.", code="donation_expired")
    compare_and_set_status(db, donation, S.AVAILABLE, S.MATCHED)
    donation.matched_ngo_id = ngo.id
    donation.matched_at = utcnow()
    record_event(db, donation.id, S.AVAILABLE, S.MATCHED, user, f"Offered to {ngo.name}")
    _commit(db, "Could not offer this donation due to a conflicting update.")
    return get_donation(db, donation.id)


def decline_offer(db: Session, donation_id: str, user: User, reason: str = "") -> Donation:
    """The offered NGO declines, or the donor/admin withdraws the offer (matched → available)."""
    donation = get_donation(db, donation_id)
    if donation.status != S.MATCHED:
        raise InvalidTransitionError(f"There is no open offer; status is '{donation.status.value}'.")
    is_offered_ngo = user.role == UserRole.NGO and user.ngo_id == donation.matched_ngo_id
    if not is_offered_ngo:
        _assert_donation_owner(user, donation)
    ngo_name = donation.matched_ngo.name if donation.matched_ngo else "the NGO"
    offered_ngo_id = donation.matched_ngo_id
    compare_and_set_status(db, donation, S.MATCHED, S.AVAILABLE)
    donation.matched_ngo_id = None
    donation.matched_at = None
    note = f"Declined by {ngo_name}" if is_offered_ngo else f"Offer to {ngo_name} withdrawn"
    record_event(
        db, donation.id, S.MATCHED, S.AVAILABLE, user, f"{note}: {reason}" if reason else note,
        notify_ngo_ids=[offered_ngo_id] if offered_ngo_id else [],
    )
    _commit(db, "Could not decline due to a conflicting update.")
    return get_donation(db, donation.id)


def record_pickup(
    db: Session,
    donation_id: str,
    user: User,
    *,
    passed: bool,
    packaging_intact: bool,
    appearance_ok: bool,
    temperature_c: Optional[float],
    notes: str,
) -> Donation:
    """The collecting NGO records its pickup inspection. Passed → picked_up; failed → rejected."""
    donation = get_donation(db, donation_id)
    current = donation.status
    if current not in (S.ACCEPTED, S.PICKUP_SCHEDULED):
        raise InvalidTransitionError(f"Pickup can only be recorded for accepted donations; status is '{current.value}'.")
    _assert_claim_actor(user, donation)
    if passed and not (packaging_intact and appearance_ok):
        raise DomainValidationError("An inspection cannot pass when packaging or appearance failed. Reject the food instead.")
    if not passed and not notes.strip():
        raise DomainValidationError("Say why the food was rejected.")
    target = S.PICKED_UP if passed else S.REJECTED
    compare_and_set_status(db, donation, current, target)
    db.add(
        FoodSafetyCheck(
            donation_id=donation.id,
            stage=SafetyCheckStage.PICKUP,
            checked_by_user_id=user.id,
            temperature_c=temperature_c,
            packaging_intact=packaging_intact,
            appearance_ok=appearance_ok,
            passed=passed,
            notes=notes.strip()[:500],
        )
    )
    note = "Picked up after inspection" if passed else f"Rejected at pickup: {notes.strip()}"
    record_event(db, donation.id, current, target, user, note)
    _commit(db, "Could not record pickup due to a conflicting update.")
    return get_donation(db, donation.id)


def confirm_delivery(
    db: Session, donation_id: str, user: User, *, recipients_served: Optional[int], notes: str
) -> Donation:
    """The NGO confirms the food reached the people it serves (picked_up → delivered)."""
    donation = get_donation(db, donation_id)
    if donation.status != S.PICKED_UP:
        raise InvalidTransitionError(f"Only picked-up donations can be delivered; status is '{donation.status.value}'.")
    _assert_claim_actor(user, donation)
    compare_and_set_status(db, donation, S.PICKED_UP, S.DELIVERED)
    _write_rescue_record(donation, recipients_served)
    note = "Delivery confirmed"
    if recipients_served:
        note += f", {recipients_served} people served"
    if notes.strip():
        note += f": {notes.strip()}"
    record_event(db, donation.id, S.PICKED_UP, S.DELIVERED, user, note)
    _commit(db, "The delivery conflicts with existing records.")
    return get_donation(db, donation.id)


def claimed_expiry_cutoff(now: dt.datetime) -> dt.datetime:
    return now - dt.timedelta(minutes=settings.claimed_expiry_grace_minutes)
