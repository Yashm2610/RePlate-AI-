"""Turn a one-line donation description into suggested form fields.

Deterministic keyword/regex rules, no language model. Every suggestion carries
the exact text it came from (``evidence``) so the donor can see why a field was
filled; nothing is submitted until the donor reviews the form. Fields the rules
cannot find are listed in ``missing`` instead of being guessed. Food-safety
fields (storage details) are never invented.
"""
from __future__ import annotations

import datetime as dt
import re
from typing import Optional

from ..models.enums import FoodCategory, TemperatureRequirement
from ..policy import MAX_PICKUP_WINDOW_HOURS

# Order matters: first match wins. Cooked dishes come before produce so
# "veg biryani" is a meal, not vegetables.
CATEGORY_KEYWORDS: list[tuple[FoodCategory, tuple[str, ...]]] = [
    (FoodCategory.BEVERAGES, ("juice", "juices", "soda", "water bottles", "bottled water", "coffee", "tea", "smoothie", "milk shake", "drinks", "beverage")),
    (FoodCategory.DAIRY, ("milk", "yogurt", "yoghurt", "cheese", "paneer", "butter", "cream", "curd", "dairy", "eggs")),
    (FoodCategory.BAKERY, ("bread", "loaf", "loaves", "baguette", "croissant", "pastry", "pastries", "muffin", "cake", "buns", "bagel", "sourdough", "cookies", "bakery")),
    (FoodCategory.PACKAGED, ("canned", "tins", "tinned", "packaged", "packets", "cereal", "pasta", "rice bags", "dry goods", "biscuits", "snack packs", "noodles")),
    (FoodCategory.COOKED_MEALS, ("biryani", "curry", "meals", "trays", "buffet", "cooked", "rice", "dal", "soup", "stew", "sandwiches", "wraps", "pizza", "lasagna", "catering", "lunch", "dinner")),
    (FoodCategory.FRESH_PRODUCE, ("apples", "bananas", "fruit", "fruits", "vegetables", "produce", "tomatoes", "potatoes", "onions", "lettuce", "salad greens", "carrots", "oranges")),
]

TEMPERATURE_KEYWORDS: list[tuple[TemperatureRequirement, tuple[str, ...]]] = [
    (TemperatureRequirement.FROZEN, ("frozen", "freezer")),
    (TemperatureRequirement.HOT_HOLDING, ("hot", "warm", "hot-held", "hot held", "chafing", "steaming")),
    (TemperatureRequirement.CHILLED, ("chilled", "cold", "refrigerated", "fridge", "cooler")),
    (TemperatureRequirement.AMBIENT, ("room temperature", "ambient", "shelf-stable", "shelf stable", "dry")),
]

DEFAULT_TEMPERATURE = {
    FoodCategory.COOKED_MEALS: TemperatureRequirement.HOT_HOLDING,
    FoodCategory.DAIRY: TemperatureRequirement.CHILLED,
    FoodCategory.BAKERY: TemperatureRequirement.AMBIENT,
    FoodCategory.FRESH_PRODUCE: TemperatureRequirement.AMBIENT,
    FoodCategory.PACKAGED: TemperatureRequirement.AMBIENT,
    FoodCategory.BEVERAGES: TemperatureRequirement.AMBIENT,
}

UNIT_ALIASES = {
    "kg": "kg", "kgs": "kg", "kilo": "kg", "kilos": "kg", "kilogram": "kg", "kilograms": "kg",
    "lb": "lbs", "lbs": "lbs", "pound": "lbs", "pounds": "lbs",
    "portion": "portions", "portions": "portions", "serving": "portions", "servings": "portions",
    "meal": "meals", "meals": "meals", "plate": "portions", "plates": "portions",
    "tray": "trays", "trays": "trays", "box": "boxes", "boxes": "boxes", "crate": "crates", "crates": "crates",
    "loaf": "loaves", "loaves": "loaves", "bag": "bags", "bags": "bags", "bottle": "bottles", "bottles": "bottles",
    "litre": "liters", "litres": "liters", "liter": "liters", "liters": "liters", "l": "liters",
    "carton": "cartons", "cartons": "cartons", "piece": "pieces", "pieces": "pieces", "pcs": "pieces",
    "can": "cans", "cans": "cans", "tin": "cans", "tins": "cans", "packet": "packets", "packets": "packets",
}

QUANTITY_RE = re.compile(
    r"(?P<qty>\d+(?:[.,]\d+)?)\s*(?P<unit>" + "|".join(sorted(map(re.escape, UNIT_ALIASES), key=len, reverse=True)) + r")\b",
    re.IGNORECASE,
)
BARE_QTY_RE = re.compile(r"\b(?P<qty>\d+(?:[.,]\d+)?)\b")
WITHIN_HOURS_RE = re.compile(r"\b(?:within|in|next|for)\s+(?P<n>\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b", re.IGNORECASE)
BY_TIME_RE = re.compile(r"\b(?:by|before|until|till)\s+(?P<h>\d{1,2})(?::(?P<m>\d{2}))?\s*(?P<ampm>am|pm)?\b", re.IGNORECASE)
AREA_RE = re.compile(r"\b(?:at|from)\s+(?P<place>[A-Z0-9][\w'&.\- ]{2,60}?)(?=[,.;]|\s+(?:by|before|until|within|in|today|tonight)\b|$)")


def _find_keyword(text: str, table):
    lowered = text.lower()
    for value, words in table:
        for w in words:
            m = re.search(r"\b" + re.escape(w) + r"\b", lowered)
            if m:
                return value, text[m.start():m.end()]
    return None, None


def _food_name(text: str, qty_span: Optional[tuple[int, int]]) -> Optional[str]:
    """The noun phrase right after the quantity ("40 trays of veg biryani" → "veg biryani")."""
    if qty_span:
        rest = text[qty_span[1]:]
        m = re.match(r"\s*(?:of\s+)?(?P<name>[A-Za-z][A-Za-z '&\-]{2,80}?)(?=\s+(?:at|from|by|before|until|within|in|available|left|today|tonight|ready|kept|stored|hot|chilled|frozen|cold|warm)\b|[,.;(]|$)", rest)
        if m:
            return m.group("name").strip().rstrip("-").strip()
    head = re.split(r"[,.;]", text, maxsplit=1)[0].strip()
    return head[:80] if 3 <= len(head) else None


def parse_donation_text(text: str, now: Optional[dt.datetime] = None) -> dict:
    now = now or dt.datetime.now(dt.timezone.utc)
    text = " ".join(text.split())[:500]
    fields: dict[str, dict] = {}

    def put(name, value, evidence, note=None):
        entry = {"value": value, "evidence": evidence}
        if note:
            entry["note"] = note
        fields[name] = entry

    qty_span = None
    m = QUANTITY_RE.search(text)
    if m:
        qty = float(m.group("qty").replace(",", "."))
        put("quantity", int(qty) if qty.is_integer() else qty, m.group(0))
        put("unit", UNIT_ALIASES[m.group("unit").lower()], m.group(0))
        qty_span = m.span()
    else:
        b = BARE_QTY_RE.search(text)
        if b:
            qty = float(b.group("qty").replace(",", "."))
            put("quantity", int(qty) if qty.is_integer() else qty, b.group(0), "No unit found: choose one.")

    category, cat_ev = _find_keyword(text, CATEGORY_KEYWORDS)
    if category:
        put("category", category.value, cat_ev)

    temperature, temp_ev = _find_keyword(text, TEMPERATURE_KEYWORDS)
    if temperature:
        put("temperature_requirement", temperature.value, temp_ev)
    elif category:
        put("temperature_requirement", DEFAULT_TEMPERATURE[category].value, cat_ev,
            f"Usual for {category.value.lower()}; confirm how it is actually stored.")

    name = _food_name(text, qty_span)
    if name:
        put("food_name", name[:1].upper() + name[1:], name)

    deadline = None
    w = WITHIN_HOURS_RE.search(text)
    if w:
        deadline = now + dt.timedelta(hours=float(w.group("n")))
        put("pickup_deadline", deadline.isoformat().replace("+00:00", "Z"), w.group(0))
    else:
        b = BY_TIME_RE.search(text)
        if b and (b.group("ampm") or b.group("m")):
            hour = int(b.group("h")) % 12 + (12 if (b.group("ampm") or "").lower() == "pm" else 0)
            if not b.group("ampm"):
                hour = int(b.group("h"))
            if hour < 24:
                put("pickup_deadline_local_time", f"{hour:02d}:{int(b.group('m') or 0):02d}", b.group(0),
                    "Local time today; set the date and time in the form.")

    a = AREA_RE.search(text)
    if a:
        put("pickup_location", a.group("place").strip(), a.group(0))

    warnings = []
    if category and deadline:
        limit = MAX_PICKUP_WINDOW_HOURS[category]
        if (deadline - now).total_seconds() / 3600 > limit:
            warnings.append(f"{category.value} can be listed for at most {limit:g} hours.")
    if category in (FoodCategory.COOKED_MEALS, FoodCategory.DAIRY) and not temperature:
        warnings.append("Say how this food has been kept (hot-held, chilled…): NGOs need it to accept safely.")

    wanted = ["food_name", "category", "quantity", "unit", "temperature_requirement", "pickup_location", "pickup_deadline"]
    missing = [f for f in wanted if f not in fields and not (f == "pickup_deadline" and "pickup_deadline_local_time" in fields)]
    return {
        "source": "rules",
        "method": "Keyword and pattern matching (no language model). Review every field before publishing.",
        "fields": fields,
        "missing": missing + ["storage_information"],
        "warnings": warnings,
    }
