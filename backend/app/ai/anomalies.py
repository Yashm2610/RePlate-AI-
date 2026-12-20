"""Rule-based anomaly flags for admins: possible duplicates and implausible listings.

A flag means "a person should look at this", never that something is wrong or
unsafe. Each flag names the rule and the facts that triggered it.
"""
from __future__ import annotations

import datetime as dt
import re
from collections import defaultdict
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models.enums import ACTIVE_STATUSES, FoodCategory
from ..models.models import Donation

DUPLICATE_WINDOW = dt.timedelta(hours=3)
MAX_PLAUSIBLE_KG = 2000
MAX_PLAUSIBLE_MEALS = 5000
PERISHABLE = {FoodCategory.COOKED_MEALS, FoodCategory.DAIRY}


def _norm(name: str) -> set[str]:
    return {w for w in re.findall(r"[a-z]+", name.lower()) if len(w) > 2}


def _similar(a: str, b: str) -> bool:
    wa, wb = _norm(a), _norm(b)
    if not wa or not wb:
        return a.strip().lower() == b.strip().lower()
    # Words match if one is a prefix of the other ("veg" ~ "vegetable", "tray" ~ "trays").
    shared = sum(1 for x in wa if any(x.startswith(y) or y.startswith(x) for y in wb))
    return shared / max(len(wa), len(wb)) >= 0.6


def find_anomalies(db: Session, *, since: Optional[dt.datetime] = None) -> list[dict]:
    since = since or dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=7)
    donations = db.execute(
        select(Donation).where(Donation.created_at >= since).order_by(Donation.created_at)
    ).scalars().all()
    flags: list[dict] = []

    def flag(d: Donation, rule: str, detail: str):
        if any(f["donation_id"] == d.id and f["rule"] == rule for f in flags):
            return
        flags.append({"donation_id": d.id, "food_name": d.food_name, "donor_id": d.donor_id,
                      "status": d.status.value, "rule": rule, "detail": detail})

    by_donor: dict[str, list[Donation]] = defaultdict(list)
    for d in donations:
        for prev in by_donor[d.donor_id]:
            if (d.created_at - prev.created_at) <= DUPLICATE_WINDOW and prev.status in ACTIVE_STATUSES | {d.status} \
                    and prev.category == d.category and _similar(prev.food_name, d.food_name):
                flag(d, "possible_duplicate",
                     f"Similar to {prev.id} ('{prev.food_name}') posted by the same donor "
                     f"{int((d.created_at - prev.created_at).total_seconds() // 60)} min earlier.")
                break
        by_donor[d.donor_id].append(d)

        if re.fullmatch(r"\s*(kg|kgs|kilos?|kilograms?)\s*", d.unit or "", re.I) and d.quantity > MAX_PLAUSIBLE_KG:
            flag(d, "implausible_quantity", f"{d.quantity:,g} kg in a single listing.")
        if d.estimated_meals and d.estimated_meals > MAX_PLAUSIBLE_MEALS:
            flag(d, "implausible_quantity", f"Estimated {d.estimated_meals:,} meals in a single listing.")
        if d.category in PERISHABLE and len((d.storage_information or "").strip()) < 10:
            flag(d, "missing_safety_info", f"{d.category.value} listed without storage/holding details.")
    return flags
