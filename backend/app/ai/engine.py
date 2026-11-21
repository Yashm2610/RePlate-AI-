from datetime import datetime, timezone
import math
from typing import List, Dict, Any

CATEGORY_RISK_WEIGHTS = {
    "Cooked Meals": 1.0,
    "Dairy & Refrigerated": 0.85,
    "Bakery & Pastry": 0.65,
    "Fresh Produce": 0.50,
    "Beverages": 0.40,
    "Packaged & Canned": 0.20
}

def analyze_food_urgency(
    category: str,
    pickup_deadline: datetime,
    quantity: float,
    storage_information: str = "",
    temperature_requirement: str = "ambient"
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    if pickup_deadline.tzinfo is None:
        pickup_deadline = pickup_deadline.replace(tzinfo=timezone.utc)
    
    diff_seconds = (pickup_deadline - now).total_seconds()
    hours_remaining = max(0.1, round(diff_seconds / 3600.0, 2))

    risk_mult = CATEGORY_RISK_WEIGHTS.get(category, 0.5)

    if hours_remaining <= 1.0:
        time_score = 98
    elif hours_remaining <= 2.0:
        time_score = 90 + round((2.0 - hours_remaining) * 8)
    elif hours_remaining <= 4.0:
        time_score = 75 + round((4.0 - hours_remaining) * 7.5)
    elif hours_remaining <= 8.0:
        time_score = 50 + round((8.0 - hours_remaining) * 6.25)
    elif hours_remaining <= 24.0:
        time_score = 25 + round((24.0 - hours_remaining) * 1.5)
    else:
        time_score = max(5, int(25 - (hours_remaining - 24)))

    qty_boost = min(10, round(math.log10(max(1.0, quantity)) * 3.5))
    temp_factor = 6 if temperature_requirement in ["hot-holding", "chilled"] else 0

    raw_score = (time_score * 0.70) + (time_score * risk_mult * 0.20) + qty_boost + temp_factor
    priority_score = min(100, max(5, round(raw_score)))

    if priority_score >= 85 or hours_remaining <= 2.0:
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

    warnings = []
    handling = []
    info_lower = (storage_information or "").lower()

    if len(info_lower.strip()) < 10:
        warnings.append("CRITICAL: Missing specific food safety holding details. Physical inspection and temperature verification required upon pickup.")

    if category == "Cooked Meals":
        if not any(k in info_lower for k in ["°", "deg", "temp", "held", "warm"]):
            warnings.append("Cooked meals require documented temperature monitoring during holding and transport.")
        handling.append("Keep hot-held meals at 60°C (140°F) or above, or rapid-chill below 4°C within 2 hours.")
        handling.append("Must be transported in insulated thermal carriers (cambro style).")
    elif category == "Dairy & Refrigerated":
        handling.append("Cold chain must be maintained at 2°C – 4°C from dock to pantry cooler.")
    else:
        handling.append("Verify packaging integrity and factory seals prior to distribution.")

    explanation = (
        f"Priority score of {priority_score}/100 generated deterministically. "
        f"Item has {hours_remaining}h remaining before pickup deadline. As '{category}', "
        f"perishability decay sensitivity is {int(risk_mult * 100)}%. "
        f"Quantity of {quantity} adds a +{qty_boost} impact weight factor."
    )

    return {
        "priority_score": priority_score,
        "urgency_level": urgency_level,
        "hours_remaining": hours_remaining,
        "recommended_timeframe": recommended_timeframe,
        "explanation": explanation,
        "handling_considerations": handling,
        "safety_warnings": warnings,
        "suggested_action": action,
        "source": "deterministic_engine"
    }


def match_ngos_for_donation(
    donation_data: Dict[str, Any],
    ngos: List[Dict[str, Any]]
) -> List[Dict[str, Any]]:
    donation_distance = donation_data.get("distance_miles", 2.0)
    category = donation_data.get("category", "Cooked Meals")
    quantity = donation_data.get("quantity", 50)
    estimated_meals = donation_data.get("estimated_meals", 50)
    temp_req = donation_data.get("temperature_requirement", "ambient")

    results = []
    for ngo in ngos:
        eff_dist = ngo.get("distance_miles", donation_distance)
        if eff_dist <= 2.0:
            prox_score = 30
        elif eff_dist <= 4.0:
            prox_score = 25
        elif eff_dist <= 6.0:
            prox_score = 18
        elif eff_dist <= 10.0:
            prox_score = 10
        else:
            prox_score = 4

        accepted = [c.strip() for c in ngo.get("accepted_categories", "").split(",")]
        cat_match = category in accepted
        cat_score = 30 if cat_match else 5

        daily_quota = ngo.get("daily_quota_meals", 800)
        if daily_quota >= estimated_meals * 1.5:
            cap_score = 20
        elif daily_quota >= estimated_meals:
            cap_score = 15
        else:
            cap_score = 6

        refrig = ngo.get("refrigerated_fleet", True)
        needs_temp = temp_req in ["chilled", "hot-holding"]
        if needs_temp:
            fleet_score = 20 if refrig else 5
        else:
            fleet_score = 20 if ngo.get("active_drivers", 4) >= 4 else 15

        total_score = min(100, max(10, prox_score + cat_score + cap_score + fleet_score))

        dist_km = round(eff_dist * 1.609, 1)
        reasons = []
        reasons.append(f"located within {dist_km} km")
        if cat_match:
            reasons.append(f"specifically accepts {category.lower()}")
        if cap_score >= 15:
            reasons.append(f"has sufficient intake capacity ({ngo.get('capacity', '800 meals/day')})")
        if needs_temp and refrig:
            reasons.append("has verified active refrigerated transport")

        explanation = f"Recommended because this organization is {', '.join(reasons)}. Overall match score: {total_score}/100."

        results.append({
            "ngo_id": ngo["id"],
            "ngo_name": ngo["name"],
            "match_score": total_score,
            "score_breakdown": {
                "proximity_score": prox_score,
                "category_score": cat_score,
                "capacity_score": cap_score,
                "fleet_score": fleet_score
            },
            "explanation": explanation,
            "is_recommended": total_score >= 75,
            "source": "deterministic_engine"
        })

    return sorted(results, key=lambda x: x["match_score"], reverse=True)

