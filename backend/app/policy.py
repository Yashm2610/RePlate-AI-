"""Business rules and constants, kept in one place so they are easy to review.

Values are conservative operating defaults for a food-rescue network, not
regulatory advice; tune them with the partner NGOs' food-safety leads.
"""
from __future__ import annotations

import datetime as dt
import re

from .models.enums import FoodCategory

# Longest pickup window a donor may publish, per category. Prepared and chilled
# foods get short windows; shelf-stable goods may wait for the next run.
MAX_PICKUP_WINDOW_HOURS: dict[FoodCategory, float] = {
    FoodCategory.COOKED_MEALS: 24,
    FoodCategory.DAIRY: 48,
    FoodCategory.BAKERY: 72,
    FoodCategory.FRESH_PRODUCE: 120,
    FoodCategory.BEVERAGES: 720,
    FoodCategory.PACKAGED: 720,
}

# Clock-skew tolerance when checking that a deadline is in the future.
DEADLINE_SKEW_SECONDS = 60

# Maximum quantity per donation (guards impact statistics against typos/abuse).
MAX_QUANTITY = 100_000

# Rough meals-per-unit heuristic (unchanged from the original implementation).
MEALS_PER_UNIT = {FoodCategory.FRESH_PRODUCE: 3.0}
DEFAULT_MEALS_PER_UNIT = 1.5

# Impact accounting.
KG_PER_NON_KG_UNIT = 1.25          # assumed weight when the unit is not kg
CO2E_KG_PER_KG_FOOD = 1.8          # kg CO2e avoided per kg of food rescued

# Matching.
AVERAGE_PICKUP_SPEED_KMH = 25.0    # urban van average incl. loading
MIN_HANDOVER_MINUTES = 20          # time needed on site to load and verify temperature

_KG_UNIT = re.compile(r"\bkgs?\b|kilo", re.IGNORECASE)


def estimate_meals(category: FoodCategory, quantity: float) -> int:
    return int(quantity * MEALS_PER_UNIT.get(category, DEFAULT_MEALS_PER_UNIT))


def to_kg(quantity: float, unit: str) -> float:
    return round(quantity * (1.0 if _KG_UNIT.search(unit or "") else KG_PER_NON_KG_UNIT), 2)


def check_pickup_deadline(category: FoodCategory, deadline: dt.datetime, now: dt.datetime | None = None) -> None:
    """Raise ``ValueError`` if the deadline is in the past or beyond the safe window."""
    now = now or dt.datetime.now(dt.timezone.utc)
    if deadline.tzinfo is None:
        deadline = deadline.replace(tzinfo=dt.timezone.utc)
    if (deadline - now).total_seconds() < -DEADLINE_SKEW_SECONDS:
        raise ValueError("Pickup deadline must be in the future.")
    max_hours = MAX_PICKUP_WINDOW_HOURS[category]
    if deadline - now > dt.timedelta(hours=max_hours):
        raise ValueError(f"Pickup deadline for '{category.value}' cannot be more than {max_hours:g} hours away.")
