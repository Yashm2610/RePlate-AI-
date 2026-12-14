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
    ACCEPTED = "accepted"
    PICKUP_SCHEDULED = "pickup_scheduled"
    COLLECTED = "collected"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    EXPIRED = "expired"


ACTIVE_STATUSES = frozenset({DonationStatus.AVAILABLE, DonationStatus.ACCEPTED, DonationStatus.PICKUP_SCHEDULED})
CLAIMED_STATUSES = frozenset({DonationStatus.ACCEPTED, DonationStatus.PICKUP_SCHEDULED})
TERMINAL_STATUSES = frozenset({DonationStatus.COMPLETED, DonationStatus.CANCELLED, DonationStatus.EXPIRED})


class NGOAvailability(str, Enum):
    ACTIVE = "active"
    BUSY = "busy"
    OFF_DUTY = "off-duty"


class VerificationStatus(str, Enum):
    PENDING = "pending"
    VERIFIED = "verified"
    REJECTED = "rejected"
