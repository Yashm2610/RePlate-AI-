"""Deterministic food-urgency engine.

The scoring curve is unchanged from the original implementation so scores stay
comparable. Changes: timezone-safe arithmetic, real (non-clamped) hours
remaining, explicit handling of food that is already past its deadline, and the
dairy refrigeration check that previously only existed in the frontend engine.
NGO matching moved to ``app.services.matching``.
"""
from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any, Dict, Optional

CATEGORY_RISK_WEIGHTS = {
    "Cooked Meals": 1.0,
    "Dairy & Refrigerated": 0.85,
    "Bakery & Pastry": 0.65,
    "Fresh Produce": 0.50,
    "Beverages": 0.40,
    "Packaged & Canned": 0.20,
}


def _value(x: Any) -> str:
    return getattr(x, "value", x)


def _time_score(hours: float) -> int:
    if hours <= 1.0:
        return 98
    if hours <= 2.0:
        return 90 + round((2.0 - hours) * 8)
    if hours <= 4.0:
        return 75 + round((4.0 - hours) * 7.5)
    if hours <= 8.0:
        return 50 + round((8.0 - hours) * 6.25)
    if hours <= 24.0:
        return 25 + round((24.0 - hours) * 1.5)
    return max(5, int(25 - (hours - 24)))


def analyze_food_urgency(
    category: Any,
    pickup_deadline: datetime,
    quantity: float,
    storage_information: str = "",
    temperature_requirement: Any = "ambient",
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    category = _value(category)
    temperature_requirement = _value(temperature_requirement)
    now = now or datetime.now(timezone.utc)
    if pickup_deadline.tzinfo is None:
        pickup_deadline = pickup_deadline.replace(tzinfo=timezone.utc)

    hours_remaining = round((pickup_deadline - now).total_seconds() / 3600.0, 2)
    is_expired = hours_remaining <= 0
    scoring_hours = max(0.1, hours_remaining)

    risk_mult = CATEGORY_RISK_WEIGHTS.get(category, 0.5)
    time_score = _time_score(scoring_hours)
    qty_boost = min(10, round(math.log10(max(1.0, quantity)) * 3.5))
    temp_factor = 6 if temperature_requirement in ("hot-holding", "chilled") else 0

    raw_score = (time_score * 0.70) + (time_score * risk_mult * 0.20) + qty_boost + temp_factor
    priority_score = min(100, max(5, round(raw_score)))

    if is_expired:
        urgency_level = "critical"
        recommended_timeframe = "Pickup deadline has passed"
        action = "Do not dispatch. Contact the donor to confirm the food is still safe or discard it."
    elif priority_score >= 85 or hours_remaining <= 2.0:
        urgency_level = "critical"
        recommended_timeframe = f"Immediate pickup (within {max(15, round(hours_remaining * 40))} minutes)"
        action = "Trigger emergency refrigerated dispatch and push notification to closest dining shelter."
    elif priority_score >= 68 or hours_remaining <= 4.0:
        urgency_level = "high"
        recommended_timeframe = "Within 1.5 – 3 hours"
        action = "Direct to active evening distribution kitchen."
    elif priority_score >= 45 or hours_remaining <= 8.0:
        urgency_level = "medium"
        recommended_timeframe = "Within 4 – 6 hours"
        action = "Allocate to regular pantry intake queue."
    else:
        urgency_level = "low"
        recommended_timeframe = "Within 12 – 24 hours"
        action = "Route to regional redistribution warehouse or family hampers."

    warnings: list[str] = []
    handling: list[str] = []
    info_lower = (storage_information or "").lower()

    if is_expired:
        warnings.append("EXPIRED: The pickup deadline has passed. Food must not be distributed without re-inspection.")
    if len(info_lower.strip()) < 10:
        warnings.append(
            "CRITICAL: Missing specific food safety holding details. Physical inspection and temperature verification required upon pickup."
        )

    if category == "Cooked Meals":
        if not any(k in info_lower for k in ("°", "deg", "temp", "held", "warm")):
            warnings.append("Cooked meals require documented temperature monitoring during holding and transport.")
        handling.append("Keep hot-held meals at 60°C (140°F) or above, or rapid-chill below 4°C within 2 hours.")
        handling.append("Must be transported in insulated thermal carriers (cambro style).")
    elif category == "Dairy & Refrigerated":
        if not any(k in info_lower for k in ("chill", "refrigerat", "cold", "°c", "°f")):
            warnings.append("Dairy items lack documented refrigeration verification.")
        handling.append("Cold chain must be maintained at 2°C – 4°C from dock to pantry cooler.")
    else:
        handling.append("Verify packaging integrity and factory seals prior to distribution.")

    explanation = (
        f"Priority score of {priority_score}/100 generated deterministically. "
        + (
            f"Pickup deadline passed {abs(hours_remaining)}h ago. "
            if is_expired
            else f"Item has {hours_remaining}h remaining before pickup deadline. "
        )
        + f"As '{category}', perishability decay sensitivity is {int(risk_mult * 100)}%. "
        f"Quantity of {quantity:g} adds a +{qty_boost} impact weight factor."
    )

    return {
        "priority_score": priority_score,
        "urgency_level": urgency_level,
        "hours_remaining": max(0.0, hours_remaining),
        "is_expired": is_expired,
        "recommended_timeframe": recommended_timeframe,
        "explanation": explanation,
        "handling_considerations": handling,
        "safety_warnings": warnings,
        "suggested_action": action,
        "source": "deterministic_engine",
    }
