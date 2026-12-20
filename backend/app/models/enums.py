"""Domain enumerations shared by ORM models, schemas and services.

They subclass ``str`` so values compare equal to plain strings and serialise
unchanged, which keeps the JSON contract identical to the previous API.
"""
from enum import Enum


class UserRole(str, Enum):
    DONOR = "donor"
    NGO = "ngo"
    ADMIN = "admin"


class FoodCategory(str, Enum):
    COOKED_MEALS = "Cooked Meals"
    BAKERY = "Bakery & Pastry"
    FRESH_PRODUCE = "Fresh Produce"
    DAIRY = "Dairy & Refrigerated"
    PACKAGED = "Packaged & Canned"
    BEVERAGES = "Beverages"


class TemperatureRequirement(str, Enum):
    AMBIENT = "ambient"
    CHILLED = "chilled"
    FROZEN = "frozen"
    HOT_HOLDING = "hot-holding"


class UrgencyLevel(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class DonationStatus(str, Enum):
    AVAILABLE = "available"
    MATCHED = "matched"  # offered to one specific NGO, awaiting its answer
    ACCEPTED = "accepted"
    PICKUP_SCHEDULED = "pickup_scheduled"
    PICKED_UP = "picked_up"  # formerly "collected"
    DELIVERED = "delivered"  # formerly "completed"
    REJECTED = "rejected"  # NGO refused the food at pickup inspection
    CANCELLED = "cancelled"
    EXPIRED = "expired"

    @classmethod
    def _missing_(cls, value):
        # API aliases for the pre-v2 names, accepted on input everywhere.
        if isinstance(value, str):
            return {"collected": cls.PICKED_UP, "completed": cls.DELIVERED}.get(value.strip().lower())
        return None


LEGACY_STATUS_ALIASES = {"collected": "picked_up", "completed": "delivered"}
OPEN_STATUSES = frozenset({DonationStatus.AVAILABLE, DonationStatus.MATCHED})
ACTIVE_STATUSES = frozenset(
    {DonationStatus.AVAILABLE, DonationStatus.MATCHED, DonationStatus.ACCEPTED, DonationStatus.PICKUP_SCHEDULED}
)
CLAIMED_STATUSES = frozenset({DonationStatus.ACCEPTED, DonationStatus.PICKUP_SCHEDULED})
TERMINAL_STATUSES = frozenset(
    {DonationStatus.DELIVERED, DonationStatus.REJECTED, DonationStatus.CANCELLED, DonationStatus.EXPIRED}
)


class SafetyCheckStage(str, Enum):
    PICKUP = "pickup"
    DELIVERY = "delivery"


class NGOAvailability(str, Enum):
    ACTIVE = "active"
    BUSY = "busy"
    OFF_DUTY = "off-duty"


class VerificationStatus(str, Enum):
    PENDING = "pending"
    VERIFIED = "verified"
    REJECTED = "rejected"
