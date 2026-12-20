"""NGO matching service.

Score (0-100) keeps the original four transparent components so the UI's
breakdown bars still read correctly:

==============  =====  ======================================================
Component       Max    Basis
==============  =====  ======================================================
proximity       30     great-circle distance NGO ↔ pickup (haversine)
category        30     NGO declares it accepts the food category
capacity        20     meals the NGO can still take today vs. donation size
fleet           20     cold/hot chain capability and driver availability
==============  =====  ======================================================

Fixes over the original engine: distance is computed *per NGO* (previously
every NGO received the donation's own distance, so proximity never
differentiated), and hard eligibility rules are applied: unverified,
off-duty, category mismatch, no drivers, or unable to reach the pickup before
the deadline. Ineligible NGOs are still listed (sorted last) with reasons, so
the ranking stays explainable.
"""
from __future__ import annotations

import datetime as dt
import math
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import utcnow
from ..models.enums import ACTIVE_STATUSES, DonationStatus, NGOAvailability, TemperatureRequirement
from ..models.models import NGO, Donation, DonationRequest
from ..policy import AVERAGE_PICKUP_SPEED_KMH, MIN_HANDOVER_MINUTES

KM_PER_MILE = 1.609344
RECOMMEND_THRESHOLD = 75
TEMPERATURE_CONTROLLED = {TemperatureRequirement.CHILLED, TemperatureRequirement.HOT_HOLDING, TemperatureRequirement.FROZEN}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _distance(donation: Donation, ngo: NGO) -> tuple[Optional[float], str]:
    if None not in (donation.latitude, donation.longitude, ngo.latitude, ngo.longitude):
        return round(haversine_km(donation.latitude, donation.longitude, ngo.latitude, ngo.longitude), 2), "coordinates"
    if donation.distance_miles is not None:
        return round(donation.distance_miles * KM_PER_MILE, 2), "donor_reported"
    return None, "unknown"


def _proximity_score(km: Optional[float]) -> int:
    if km is None:
        return 10  # neutral-low: cannot verify proximity
    for limit, score in ((3.2, 30), (6.4, 25), (9.7, 18), (16.1, 10)):
        if km <= limit:
            return score
    return 4


def meals_committed_today(db: Session, now: dt.datetime) -> dict[str, int]:
    """Meals each NGO has already claimed since 00:00 UTC (live claims only)."""
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    stmt = (
        select(DonationRequest.ngo_id, func.coalesce(func.sum(Donation.estimated_meals), 0))
        .join(Donation, Donation.id == DonationRequest.donation_id)
        .where(
            DonationRequest.created_at >= day_start,
            Donation.status.notin_([DonationStatus.CANCELLED, DonationStatus.EXPIRED, DonationStatus.REJECTED]),
        )
        .group_by(DonationRequest.ngo_id)
    )
    return {ngo_id: int(total) for ngo_id, total in db.execute(stmt).all()}


def rank_ngos_for_donation(db: Session, donation: Donation, now: Optional[dt.datetime] = None) -> list[dict]:
    now = now or utcnow()
    ngos = db.execute(select(NGO).order_by(NGO.id)).scalars().all()
    committed = meals_committed_today(db, now)
    minutes_left = (donation.pickup_deadline - now).total_seconds() / 60
    is_active = donation.status in ACTIVE_STATUSES
    needs_temp_control = donation.temperature_requirement in TEMPERATURE_CONTROLLED
    need = max(1, donation.estimated_meals)
    category = donation.category

    results = []
    for ngo in ngos:
        reasons_for: list[str] = []
        blockers: list[str] = []

        km, source = _distance(donation, ngo)
        prox = _proximity_score(km)
        eta = round(km / AVERAGE_PICKUP_SPEED_KMH * 60 + MIN_HANDOVER_MINUTES) if km is not None else None
        if km is not None:
            reasons_for.append(f"located {km:.1f} km away" + (" (donor-reported)" if source == "donor_reported" else ""))

        accepts = category in ngo.accepted_categories
        cat = 30 if accepts else 0
        if accepts:
            reasons_for.append(f"accepts {category.value.lower()}")
        else:
            blockers.append(f"does not accept {category.value.lower()}")

        remaining = max(0, ngo.daily_quota_meals - committed.get(ngo.id, 0))
        if remaining >= need * 1.5:
            cap = 20
        elif remaining >= need:
            cap = 15
        elif remaining >= need * 0.5:
            cap = 8
        else:
            cap = 3
        if cap >= 15:
            reasons_for.append(f"has capacity for {remaining} more meals today")

        if needs_temp_control:
            fleet = 20 if ngo.refrigerated_fleet else 5
            if ngo.refrigerated_fleet:
                reasons_for.append("operates temperature-controlled transport")
        else:
            fleet = 20 if ngo.active_drivers >= 4 else 15 if ngo.active_drivers >= 1 else 5
        if ngo.availability == NGOAvailability.BUSY:
            fleet = fleet // 2

        if not ngo.is_verified:
            blockers.append(f"verification is {ngo.verification_status.value}")
        if ngo.availability == NGOAvailability.OFF_DUTY:
            blockers.append("is off-duty")
        if ngo.active_drivers == 0:
            blockers.append("has no active drivers")
        if not is_active:
            blockers.append(f"donation is {donation.status.value}")
        elif minutes_left <= 0:
            blockers.append("pickup deadline has passed")
        elif eta is not None and eta > minutes_left:
            blockers.append(f"needs ~{eta} min to collect but only {int(minutes_left)} min remain")

        total = max(0, min(100, prox + cat + cap + fleet))
        eligible = not blockers
        if eligible:
            explanation = f"Recommended because this organization {', '.join(reasons_for) or 'meets the basic criteria'}. Overall match score: {total}/100."
        else:
            explanation = f"Not eligible: {'; '.join(blockers)}. Overall match score: {total}/100."

        results.append(
            {
                "ngo_id": ngo.id,
                "ngo_name": ngo.name,
                "match_score": total,
                "score_breakdown": {
                    "proximity_score": prox,
                    "category_score": cat,
                    "capacity_score": cap,
                    "fleet_score": fleet,
                },
                "explanation": explanation,
                "is_recommended": eligible and total >= RECOMMEND_THRESHOLD,
                "eligible": eligible,
                "ineligibility_reasons": blockers,
                "distance_km": km,
                "distance_source": source,
                "eta_minutes": eta,
                "remaining_capacity_meals": remaining,
                "source": "deterministic_engine",
            }
        )

    results.sort(key=lambda r: (not r["eligible"], -r["match_score"], r["distance_km"] if r["distance_km"] is not None else math.inf))
    return results
