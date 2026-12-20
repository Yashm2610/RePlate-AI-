"""Platform statistics computed with SQL aggregates (no full-table loads).

Impact figures come only from ``RescueRecord`` rows, i.e. rescues that were
actually completed. The previous hard-coded offsets (+148,200 meals etc.) and
the carbon total that counted unclaimed and cancelled food were removed.
"""
from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models.enums import DonationStatus as S, VerificationStatus
from ..models.models import NGO, Donation, RescueRecord


def _status_counts(db: Session) -> dict[S, int]:
    rows = db.execute(select(Donation.status, func.count()).group_by(Donation.status)).all()
    return {status: count for status, count in rows}


def dashboard_stats(db: Session) -> dict:
    counts = _status_counts(db)
    active = (S.AVAILABLE, S.MATCHED, S.ACCEPTED, S.PICKUP_SCHEDULED)
    meals_active = db.execute(
        select(func.coalesce(func.sum(Donation.estimated_meals), 0)).where(Donation.status.in_(active))
    ).scalar_one()
    carbon = db.execute(select(func.coalesce(func.sum(RescueRecord.carbon_saved_kg), 0.0))).scalar_one()
    return {
        "active_donations": sum(counts.get(s, 0) for s in active),
        "pending_pickups": counts.get(S.ACCEPTED, 0) + counts.get(S.PICKUP_SCHEDULED, 0),
        "completed_rescues": counts.get(S.PICKED_UP, 0) + counts.get(S.DELIVERED, 0),
        "total_meals_capacity": int(meals_active),
        "total_carbon_offset_kg": round(float(carbon), 1),
    }


def impact_stats(db: Session) -> dict:
    meals, kg, carbon = db.execute(
        select(
            func.coalesce(func.sum(RescueRecord.meals_rescued), 0),
            func.coalesce(func.sum(RescueRecord.food_rescued_kg), 0.0),
            func.coalesce(func.sum(RescueRecord.carbon_saved_kg), 0.0),
        )
    ).one()
    donors = db.execute(select(func.count(func.distinct(Donation.donor_id)))).scalar_one()
    ngos = db.execute(
        select(func.count()).select_from(NGO).where(NGO.verification_status == VerificationStatus.VERIFIED)
    ).scalar_one()

    counts = _status_counts(db)
    completed, expired = counts.get(S.DELIVERED, 0), counts.get(S.EXPIRED, 0) + counts.get(S.REJECTED, 0)
    # Success = share of resolved donations that were rescued. Donor
    # cancellations are not counted as failures.
    resolved = completed + expired
    success_rate = round(completed / resolved * 100, 1) if resolved else 0.0

    return {
        "meals_rescued": int(meals),
        "food_rescued_kg": round(float(kg), 1),
        "carbon_offset_kg": round(float(carbon), 1),
        "active_donors": int(donors),
        "active_ngos": int(ngos),
        "rescue_success_rate": success_rate,
    }
