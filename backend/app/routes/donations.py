from enum import Enum
from typing import Optional, Type, TypeVar

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..ai.engine import analyze_food_urgency
from ..database import get_db
from ..deps import get_current_user, require_roles
from ..exceptions import ERROR_RESPONSES, DomainValidationError
from ..models.enums import DonationStatus, FoodCategory, UrgencyLevel, UserRole
from ..models.models import User
from ..schemas.schemas import (
    AcceptDonationRequest,
    DeclineRequest,
    DeliveryConfirmRequest,
    FoodSafetyCheckOut,
    OfferRequest,
    PickupInspectionRequest,
    DonationCreate,
    DonationOut,
    DonationUpdate,
    MessageOut,
    NGOMatchOut,
    SchedulePickupRequest,
    StatusEventOut,
    UpdateStatusRequest,
    UrgencyAnalysisOut,
)
from ..services import donations as donation_service
from ..services import lifecycle
from ..services.expiry import expire_overdue_donations
from ..services.matching import rank_ngos_for_donation

router = APIRouter(prefix="/api/donations", tags=["Donations"])

AUTH_ERRORS = {k: ERROR_RESPONSES[k] for k in (401, 403, 404, 409, 422)}
E = TypeVar("E", bound=Enum)


def _enum_filter(enum_cls: Type[E], value: Optional[str], name: str) -> Optional[E]:
    """Accepts enum values, plus "all"/"" meaning no filter (legacy client behaviour)."""
    if value is None or value.strip().lower() in ("", "all"):
        return None
    try:
        return enum_cls(value.strip())
    except ValueError:
        allowed = ", ".join(m.value for m in enum_cls)
        raise DomainValidationError(f"Invalid {name} '{value}'. Allowed: {allowed}")


# --------------------------------------------------------------------------- read (public)

@router.get("", response_model=list[DonationOut], summary="List donations")
def list_donations(
    category: Optional[str] = Query(None, description="Food category, or 'all'"),
    status: Optional[str] = Query(None, description="Lifecycle status, or 'all'"),
    urgency: Optional[str] = Query(None, description="Live urgency level, or 'all'"),
    search: Optional[str] = Query(None, max_length=100, description="Matches food name, donor name or id"),
    donor_id: Optional[str] = Query(None, description="Only donations posted by this donor"),
    ngo_id: Optional[str] = Query(None, description="Only donations claimed by this NGO"),
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """Ordered by pickup deadline (soonest first). Overdue donations are expired
    before the list is built, so `status=available` never returns stale food."""
    expire_overdue_donations(db)
    return donation_service.list_donations(
        db,
        category=_enum_filter(FoodCategory, category, "category"),
        status=_enum_filter(DonationStatus, status, "status"),
        urgency=_enum_filter(UrgencyLevel, urgency, "urgency"),
        search=search.strip() if search else None,
        donor_id=donor_id,
        ngo_id=ngo_id,
        limit=limit,
        offset=offset,
    )


@router.get("/{donation_id}", response_model=DonationOut, summary="Get a donation",
            responses={404: ERROR_RESPONSES[404]})
def get_donation(donation_id: str, db: Session = Depends(get_db)):
    expire_overdue_donations(db)
    return donation_service.serialize_donation(donation_service.get_donation(db, donation_id))


@router.get("/{donation_id}/ai-analysis", response_model=UrgencyAnalysisOut, summary="Urgency & food-safety analysis",
            responses={404: ERROR_RESPONSES[404]})
def get_ai_analysis(donation_id: str, db: Session = Depends(get_db)):
    d = donation_service.get_donation(db, donation_id)
    return analyze_food_urgency(d.category, d.pickup_deadline, d.quantity, d.storage_information, d.temperature_requirement)


@router.get("/{donation_id}/match-ngos", response_model=list[NGOMatchOut], summary="Ranked NGO matches",
            responses={404: ERROR_RESPONSES[404]})
@router.get("/{donation_id}/ngo-matches", response_model=list[NGOMatchOut], include_in_schema=False)
def get_matching_recommendations(donation_id: str, db: Session = Depends(get_db)):
    """Eligible NGOs first, then by score and distance. See `app/services/matching.py` for the scoring rules."""
    return rank_ngos_for_donation(db, donation_service.get_donation(db, donation_id))


@router.get("/{donation_id}/history", response_model=list[StatusEventOut], summary="Lifecycle audit trail",
            responses=AUTH_ERRORS)
def get_history(donation_id: str, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return donation_service.donation_history(db, donation_id)


# --------------------------------------------------------------------------- write (authenticated)

@router.post("", response_model=DonationOut, status_code=201, summary="Publish a donation (donor/admin)",
             responses=AUTH_ERRORS)
def create_donation(
    data: DonationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.DONOR, UserRole.ADMIN)),
):
    """Donors always post as themselves (`donor_id`/`donor_name` in the body are
    ignored). Admins must pass `donor_id`. Urgency and estimated meals are computed."""
    return donation_service.serialize_donation(donation_service.create_donation(db, data, user))


@router.patch("/{donation_id}", response_model=DonationOut, summary="Edit an available donation (owner/admin)",
              responses=AUTH_ERRORS)
def update_donation(donation_id: str, data: DonationUpdate, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)):
    """Descriptive fields only; `status` is rejected here. Use the lifecycle endpoints instead."""
    return donation_service.serialize_donation(donation_service.update_donation(db, donation_id, data, user))


@router.delete("/{donation_id}", response_model=MessageOut, summary="Cancel a donation (owner/admin)",
               responses=AUTH_ERRORS)
def cancel_donation(donation_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Soft cancel: the record and its history are kept. Not allowed once collected."""
    lifecycle.transition(db, donation_id, user, DonationStatus.CANCELLED, "Cancelled")
    return {"message": f"Donation {donation_id} cancelled successfully."}


@router.post("/{donation_id}/accept", response_model=DonationOut, summary="Claim a donation (NGO/admin)",
             responses=AUTH_ERRORS)
def accept_donation(donation_id: str, req: Optional[AcceptDonationRequest] = None, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)):
    """Atomic: if two NGOs accept at once, exactly one succeeds and the other gets `409 already_claimed`."""
    donation = lifecycle.claim_donation(db, donation_id, user, req.ngo_id if req else None)
    return donation_service.serialize_donation(donation)


@router.post("/{donation_id}/schedule-pickup", response_model=DonationOut, summary="Schedule or reschedule pickup",
             responses=AUTH_ERRORS)
@router.post("/{donation_id}/schedule", response_model=DonationOut, include_in_schema=False)
def schedule_pickup(donation_id: str, req: SchedulePickupRequest, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)):
    donation = lifecycle.schedule_pickup(db, donation_id, user, req.pickup_time, req.fleet_assigned)
    return donation_service.serialize_donation(donation)


@router.patch("/{donation_id}/status", response_model=DonationOut, summary="Advance the rescue workflow",
              responses=AUTH_ERRORS)
@router.put("/{donation_id}/status", response_model=DonationOut, include_in_schema=False)
def update_pickup_status(donation_id: str, req: UpdateStatusRequest, db: Session = Depends(get_db),
                         user: User = Depends(get_current_user)):
    """Simple transitions: accepted → pickup_scheduled | picked_up | cancelled; pickup_scheduled → picked_up | cancelled;
    picked_up → delivered. Old names `collected`/`completed` are accepted as aliases. Prefer `/pickup` (records the
    food-safety inspection) and `/deliver`. Re-sending the current status is a no-op."""
    donation = lifecycle.transition(db, donation_id, user, req.status, req.note)
    return donation_service.serialize_donation(donation)


@router.post("/{donation_id}/offer", response_model=DonationOut, summary="Offer an available donation to one NGO",
             responses=AUTH_ERRORS)
def offer_donation(donation_id: str, req: OfferRequest, db: Session = Depends(get_db),
                   user: User = Depends(get_current_user)):
    """Donor/admin. Status becomes `matched`; only that NGO can accept until it declines or the offer is withdrawn."""
    return donation_service.serialize_donation(lifecycle.offer_to_ngo(db, donation_id, user, req.ngo_id))


@router.post("/{donation_id}/decline", response_model=DonationOut, summary="Decline or withdraw an offer",
             responses=AUTH_ERRORS)
def decline_offer(donation_id: str, req: Optional[DeclineRequest] = None, db: Session = Depends(get_db),
                  user: User = Depends(get_current_user)):
    """The offered NGO declines, or the donor/admin withdraws. Status returns to `available`."""
    donation = lifecycle.decline_offer(db, donation_id, user, req.reason if req else "")
    return donation_service.serialize_donation(donation)


@router.post("/{donation_id}/pickup", response_model=DonationOut, summary="Record pickup with a food-safety inspection",
             responses=AUTH_ERRORS)
def record_pickup(donation_id: str, req: PickupInspectionRequest, db: Session = Depends(get_db),
                  user: User = Depends(get_current_user)):
    """Collecting NGO only. A passed inspection moves the donation to `picked_up`; a failed one to `rejected`."""
    donation = lifecycle.record_pickup(db, donation_id, user, **req.model_dump())
    return donation_service.serialize_donation(donation)


@router.post("/{donation_id}/deliver", response_model=DonationOut, summary="Confirm delivery to recipients",
             responses=AUTH_ERRORS)
def confirm_delivery(donation_id: str, req: Optional[DeliveryConfirmRequest] = None, db: Session = Depends(get_db),
                     user: User = Depends(get_current_user)):
    req = req or DeliveryConfirmRequest()
    donation = lifecycle.confirm_delivery(db, donation_id, user, recipients_served=req.recipients_served, notes=req.notes)
    return donation_service.serialize_donation(donation)


@router.get("/{donation_id}/safety-checks", response_model=list[FoodSafetyCheckOut],
            summary="Food-safety inspections recorded for a donation", responses=AUTH_ERRORS)
def safety_checks(donation_id: str, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return donation_service.get_donation(db, donation_id).safety_checks


@router.post("/{donation_id}/complete", response_model=DonationOut, summary="Confirm delivery (alias of /deliver without details)",
             responses=AUTH_ERRORS)
def complete_rescue(donation_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    donation = lifecycle.transition(db, donation_id, user, DonationStatus.DELIVERED)
    return donation_service.serialize_donation(donation)
