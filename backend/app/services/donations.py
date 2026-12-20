"""Donation queries, creation and editing, plus the API serializer."""
from __future__ import annotations

import datetime as dt
from typing import Optional

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from ..ai.engine import analyze_food_urgency
from ..database import utcnow
from ..exceptions import ConflictError, DomainValidationError, ForbiddenError, NotFoundError
from ..models.enums import ACTIVE_STATUSES, DonationStatus, FoodCategory, UrgencyLevel, UserRole
from ..models.models import Donation, DonationRequest, DonationStatusEvent, User
from ..policy import check_pickup_deadline, estimate_meals
from ..schemas.schemas import DonationCreate, DonationUpdate
from .images import sync_donation_image
from .notifications import publish_donation_changed

NGO_AVATAR = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&h=120&q=80"
DEFAULT_IMAGES = {
    FoodCategory.COOKED_MEALS: "https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=600&q=80",
}
FALLBACK_IMAGE = "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80"

# Load the claim and its NGO in the same round trips (avoids N+1 queries in lists).
_LOAD_OPTIONS = (selectinload(Donation.claim).joinedload(DonationRequest.ngo), selectinload(Donation.matched_ngo))


def get_donation(db: Session, donation_id: str) -> Donation:
    stmt = (
        select(Donation)
        .options(*_LOAD_OPTIONS)
        .where(Donation.id == donation_id)
        .execution_options(populate_existing=True)
    )
    donation = db.execute(stmt).scalar_one_or_none()
    if donation is None:
        raise NotFoundError("Donation not found")
    return donation


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def list_donations(
    db: Session,
    *,
    category: Optional[FoodCategory] = None,
    status: Optional[DonationStatus] = None,
    urgency: Optional[UrgencyLevel] = None,
    search: Optional[str] = None,
    donor_id: Optional[str] = None,
    ngo_id: Optional[str] = None,
    limit: int = 200,
    offset: int = 0,
) -> list[dict]:
    stmt = select(Donation).options(*_LOAD_OPTIONS).order_by(Donation.pickup_deadline.asc(), Donation.id)
    if category:
        stmt = stmt.where(Donation.category == category)
    if status:
        stmt = stmt.where(Donation.status == status)
    if donor_id:
        stmt = stmt.where(Donation.donor_id == donor_id)
    if ngo_id:
        stmt = stmt.join(DonationRequest, DonationRequest.donation_id == Donation.id).where(DonationRequest.ngo_id == ngo_id)
    if search:
        like = f"%{_escape_like(search)}%"
        stmt = stmt.where(
            or_(
                Donation.food_name.ilike(like, escape="\\"),
                Donation.donor_name.ilike(like, escape="\\"),
                Donation.id.ilike(like, escape="\\"),
            )
        )

    now = utcnow()
    if urgency is None:
        rows = db.execute(stmt.offset(offset).limit(limit)).scalars().all()
        return [serialize_donation(d, now) for d in rows]

    # Urgency is computed live, so this filter runs after serialisation.
    out = [serialize_donation(d, now) for d in db.execute(stmt).scalars().all()]
    out = [d for d in out if d["urgency"] == urgency]
    return out[offset : offset + limit]


def serialize_donation(d: Donation, now: Optional[dt.datetime] = None) -> dict:
    analysis = analyze_food_urgency(
        category=d.category,
        pickup_deadline=d.pickup_deadline,
        quantity=d.quantity,
        storage_information=d.storage_information,
        temperature_requirement=d.temperature_requirement,
        now=now,
    )
    active = d.status in ACTIVE_STATUSES
    claimed = None
    if d.claim is not None and d.claim.ngo is not None:
        ngo = d.claim.ngo
        claimed = {
            "id": ngo.id,
            "name": ngo.name,
            "contactPerson": ngo.contact_person,
            "phone": ngo.phone,
            "avatar": NGO_AVATAR,
            "fleetAssigned": d.claim.fleet_assigned or ngo.fleet_assigned or None,
            "pickupTime": d.claim.pickup_time,
        }
    return {
        "id": d.id,
        "donor_id": d.donor_id,
        "donor_name": d.donor_name,
        "donor_type": d.donor_type,
        "food_name": d.food_name,
        "category": d.category,
        "quantity": d.quantity,
        "unit": d.unit,
        "description": d.description,
        "food_type": d.food_type,
        "storage_information": d.storage_information,
        "temperature_requirement": d.temperature_requirement,
        "pickup_location": d.pickup_location,
        "pickup_area": d.pickup_area,
        "latitude": d.latitude,
        "longitude": d.longitude,
        "distance_miles": d.distance_miles,
        "pickup_deadline": d.pickup_deadline,
        "status": d.status,
        "urgency": analysis["urgency_level"] if active else d.urgency,
        "priority_score": analysis["priority_score"] if active else 0,
        "hours_remaining": analysis["hours_remaining"],
        "is_expired": d.status == DonationStatus.EXPIRED or (active and analysis["is_expired"]),
        "estimated_meals": d.estimated_meals,
        "image_url": d.image_url,
        "created_at": d.created_at,
        "updated_at": d.updated_at,
        "claimed_by_ngo": claimed,
        "matched_ngo": (
            {"id": d.matched_ngo.id, "name": d.matched_ngo.name, "matched_at": d.matched_at}
            if d.status == DonationStatus.MATCHED and d.matched_ngo is not None
            else None
        ),
    }


def _urgency_snapshot(category, deadline, quantity, storage, temperature) -> UrgencyLevel:
    return UrgencyLevel(
        analyze_food_urgency(category, deadline, quantity, storage, temperature)["urgency_level"]
    )


def create_donation(db: Session, data: DonationCreate, user: User) -> Donation:
    if user.role == UserRole.ADMIN:
        if not data.donor_id:
            raise DomainValidationError("Admins must specify donor_id when posting on behalf of a donor.")
        donor = db.get(User, data.donor_id)
        if donor is None or donor.role != UserRole.DONOR:
            raise DomainValidationError(f"donor_id '{data.donor_id}' is not a donor account.")
        donor_name = data.donor_name or donor.organization
    elif user.role == UserRole.DONOR:
        donor = user
        donor_name = user.organization  # client-supplied identity fields are ignored
    else:
        raise ForbiddenError("Only donor accounts can publish donations.", code="insufficient_role")

    donation = Donation(
        donor_id=donor.id,
        donor_name=donor_name,
        donor_type=data.donor_type or "Commercial Kitchen",
        food_name=data.food_name,
        category=data.category,
        quantity=data.quantity,
        unit=data.unit,
        description=data.description,
        food_type=data.food_type or "Prepared",
        storage_information=data.storage_information,
        temperature_requirement=data.temperature_requirement,
        pickup_location=data.pickup_location,
        pickup_area=data.pickup_area,
        latitude=data.latitude,
        longitude=data.longitude,
        distance_miles=data.distance_miles,
        pickup_deadline=data.pickup_deadline,
        status=DonationStatus.AVAILABLE,
        urgency=_urgency_snapshot(
            data.category, data.pickup_deadline, data.quantity, data.storage_information, data.temperature_requirement
        ),
        estimated_meals=estimate_meals(data.category, data.quantity),
        image_url=data.image_url or DEFAULT_IMAGES.get(data.category, FALLBACK_IMAGE),
    )
    db.add(donation)
    db.flush()  # assigns the id for the audit event
    db.add(
        DonationStatusEvent(
            donation_id=donation.id, from_status=None, to_status=DonationStatus.AVAILABLE,
            actor_user_id=user.id, note="Donation published",
        )
    )
    publish_donation_changed(db, donation, "created")
    sync_donation_image(db, donation, user)
    db.commit()
    return get_donation(db, donation.id)


def update_donation(db: Session, donation_id: str, data: DonationUpdate, user: User) -> Donation:
    donation = get_donation(db, donation_id)
    if not (user.role == UserRole.ADMIN or (user.role == UserRole.DONOR and donation.donor_id == user.id)):
        raise ForbiddenError("Only the donor who posted this donation (or an admin) can edit it.", code="not_donation_owner")
    if donation.status != DonationStatus.AVAILABLE:
        raise ConflictError(
            f"Only available donations can be edited (current status: '{donation.status.value}').", code="not_editable"
        )

    changes = data.model_dump(exclude_unset=True)
    if not changes:
        return donation
    for field, value in changes.items():
        if value is None and field not in {"image_url"}:
            raise DomainValidationError(f"'{field}' cannot be null.")
        setattr(donation, field, value)

    if "pickup_deadline" in changes or "category" in changes:
        try:
            check_pickup_deadline(donation.category, donation.pickup_deadline)
        except ValueError as exc:
            raise DomainValidationError(str(exc)) from None
    donation.estimated_meals = estimate_meals(donation.category, donation.quantity)
    donation.urgency = _urgency_snapshot(
        donation.category, donation.pickup_deadline, donation.quantity,
        donation.storage_information, donation.temperature_requirement,
    )
    publish_donation_changed(db, donation, "edited")
    if "image_url" in changes:
        sync_donation_image(db, donation, user)
    db.commit()
    return get_donation(db, donation.id)


def donation_history(db: Session, donation_id: str) -> list[DonationStatusEvent]:
    get_donation(db, donation_id)  # 404 if missing
    stmt = select(DonationStatusEvent).where(DonationStatusEvent.donation_id == donation_id).order_by(DonationStatusEvent.id)
    return list(db.execute(stmt).scalars().all())
