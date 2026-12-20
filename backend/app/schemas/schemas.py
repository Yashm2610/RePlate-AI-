"""Request/response contracts.

Response field names are unchanged from the original API (snake_case, plus the
camelCase ``claimed_by_ngo`` object the frontend already consumes); new fields
are additive only.
"""
from __future__ import annotations

import datetime as dt
import re
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from ..models.enums import (
    DonationStatus,
    SafetyCheckStage,
    FoodCategory,
    NGOAvailability,
    TemperatureRequirement,
    UrgencyLevel,
    UserRole,
    VerificationStatus,
)
from ..policy import MAX_QUANTITY, check_pickup_deadline

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _aware(value: dt.datetime) -> dt.datetime:
    return value if value.tzinfo else value.replace(tzinfo=dt.timezone.utc)


def _check_image_url(value: Optional[str]) -> Optional[str]:
    if value in (None, ""):
        return None
    if not value.lower().startswith(("https://", "http://")):
        raise ValueError("image_url must be an http(s) URL.")
    return value


def _check_coordinates(lat: Optional[float], lng: Optional[float]) -> None:
    if (lat is None) != (lng is None):
        raise ValueError("latitude and longitude must be provided together.")


class APIModel(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --------------------------------------------------------------------------- auth

class NGORegistration(APIModel):
    address: str = Field(..., min_length=3, max_length=255)
    contact_person: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=5, max_length=40)
    capacity_meals_per_day: int = Field(..., gt=0, le=100_000)
    accepted_categories: list[FoodCategory] = Field(..., min_length=1)
    latitude: Optional[float] = Field(None, ge=-90, le=90)
    longitude: Optional[float] = Field(None, ge=-180, le=180)
    refrigerated_fleet: bool = False
    active_drivers: int = Field(1, ge=0, le=500)

    @model_validator(mode="after")
    def _coords(self):
        _check_coordinates(self.latitude, self.longitude)
        return self


class RegisterRequest(APIModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., max_length=254)
    password: str = Field(..., min_length=8, max_length=128)
    role: Literal[UserRole.DONOR, UserRole.NGO] = Field(..., description="Admins cannot self-register.")
    organization: str = Field(..., min_length=2, max_length=160)
    ngo: Optional[NGORegistration] = Field(None, description="Required when role is 'ngo'. The NGO starts as 'pending' verification.")

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.lower()
        if not _EMAIL_RE.match(v):
            raise ValueError("Invalid email address.")
        return v

    @field_validator("password")
    @classmethod
    def _password(cls, v: str) -> str:
        if v.strip() != v or len(set(v)) < 4:
            raise ValueError("Password must not have surrounding spaces and must not be trivially repetitive.")
        return v

    @model_validator(mode="after")
    def _ngo_details(self):
        if self.role == UserRole.NGO and self.ngo is None:
            raise ValueError("NGO registration requires an 'ngo' object.")
        if self.role != UserRole.NGO and self.ngo is not None:
            raise ValueError("'ngo' details are only allowed for role 'ngo'.")
        return self


class LoginRequest(APIModel):
    email: str = Field(..., max_length=254)
    password: str = Field(..., max_length=128)


class DemoLoginRequest(APIModel):
    role: UserRole


class UserOut(ORMModel):
    id: str
    name: str
    email: str
    role: UserRole
    organization: str
    ngo_id: Optional[str] = None
    email_verified: bool = False
    created_at: dt.datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int = Field(..., description="Access token lifetime in seconds.")
    refresh_token: str = Field(..., description="Opaque single-use token for POST /api/auth/refresh. Rotated on every use.")
    refresh_expires_in: int = Field(..., description="Refresh token lifetime in seconds.")
    user: UserOut


class RefreshRequest(APIModel):
    refresh_token: str = Field(..., min_length=10, max_length=200)


class TokenRequest(APIModel):
    token: str = Field(..., min_length=10, max_length=200)


class PasswordResetRequest(APIModel):
    email: str = Field(..., max_length=254)


class PasswordResetConfirm(APIModel):
    token: str = Field(..., min_length=10, max_length=200)
    new_password: str = Field(..., min_length=8, max_length=128)


# --------------------------------------------------------------------------- NGOs

class NGOOut(ORMModel):
    id: str
    name: str
    contact_person: str
    phone: str
    address: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    capacity: str
    daily_quota_meals: int
    accepted_categories: list[FoodCategory]
    availability: NGOAvailability
    active_drivers: int
    refrigerated_fleet: bool
    fleet_assigned: str
    rating: float
    verification_status: VerificationStatus


class NGOUpdate(APIModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    contact_person: Optional[str] = Field(None, min_length=2, max_length=120)
    phone: Optional[str] = Field(None, min_length=5, max_length=40)
    availability: Optional[NGOAvailability] = None
    active_drivers: Optional[int] = Field(None, ge=0, le=500)
    refrigerated_fleet: Optional[bool] = None
    daily_quota_meals: Optional[int] = Field(None, gt=0, le=100_000)
    fleet_assigned: Optional[str] = Field(None, max_length=120)
    accepted_categories: Optional[list[FoodCategory]] = Field(None, min_length=1)


class NGOVerificationUpdate(APIModel):
    verification_status: VerificationStatus


# --------------------------------------------------------------------------- donations

class DonationCreate(APIModel):
    # Unknown keys (e.g. legacy client fields) are ignored rather than rejected.
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    food_name: str = Field(..., min_length=2, max_length=160)
    category: FoodCategory
    quantity: float = Field(..., gt=0, le=MAX_QUANTITY)
    unit: str = Field(..., min_length=1, max_length=60)
    description: str = Field("", max_length=2000)
    food_type: str = Field("Prepared", max_length=60)
    storage_information: str = Field("", max_length=2000)
    temperature_requirement: TemperatureRequirement = TemperatureRequirement.AMBIENT
    pickup_location: str = Field(..., min_length=2, max_length=255)
    pickup_area: str = Field("", max_length=120)
    latitude: Optional[float] = Field(None, ge=-90, le=90, description="Pickup coordinates enable real distance matching.")
    longitude: Optional[float] = Field(None, ge=-180, le=180)
    distance_miles: Optional[float] = Field(None, ge=0, le=500, description="Donor-reported distance, used only without coordinates.")
    pickup_deadline: dt.datetime
    image_url: Optional[str] = Field(None, max_length=1024)
    donor_type: str = Field("Commercial Kitchen", max_length=60)
    # Server-assigned for donors; only admins may post on behalf of a donor.
    donor_id: Optional[str] = Field(None, description="Admin only. Ignored for donor accounts.")
    donor_name: Optional[str] = Field(None, max_length=160, description="Admin only. Donors post under their organisation.")
    urgency: Optional[UrgencyLevel] = Field(None, description="Deprecated: urgency is computed server-side and this value is ignored.")

    @field_validator("image_url")
    @classmethod
    def _image(cls, v: Optional[str]) -> Optional[str]:
        return _check_image_url(v)

    @field_validator("pickup_deadline")
    @classmethod
    def _deadline_aware(cls, v: dt.datetime) -> dt.datetime:
        return _aware(v)

    @model_validator(mode="after")
    def _cross_field(self):
        _check_coordinates(self.latitude, self.longitude)
        check_pickup_deadline(self.category, self.pickup_deadline)
        return self


class DonationUpdate(APIModel):
    """Descriptive fields only. Status changes go through the lifecycle endpoints."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    food_name: Optional[str] = Field(None, min_length=2, max_length=160)
    category: Optional[FoodCategory] = None
    quantity: Optional[float] = Field(None, gt=0, le=MAX_QUANTITY)
    unit: Optional[str] = Field(None, min_length=1, max_length=60)
    description: Optional[str] = Field(None, max_length=2000)
    storage_information: Optional[str] = Field(None, max_length=2000)
    temperature_requirement: Optional[TemperatureRequirement] = None
    pickup_location: Optional[str] = Field(None, min_length=2, max_length=255)
    pickup_area: Optional[str] = Field(None, max_length=120)
    pickup_deadline: Optional[dt.datetime] = None
    image_url: Optional[str] = Field(None, max_length=1024)

    @field_validator("image_url")
    @classmethod
    def _image(cls, v: Optional[str]) -> Optional[str]:
        return _check_image_url(v)

    @field_validator("pickup_deadline")
    @classmethod
    def _deadline_aware(cls, v: Optional[dt.datetime]) -> Optional[dt.datetime]:
        return _aware(v) if v else v


class ClaimedByNGO(BaseModel):
    id: str
    name: str
    contactPerson: str
    phone: str
    avatar: str
    fleetAssigned: Optional[str] = None
    pickupTime: Optional[dt.datetime] = None


class MatchedNGO(BaseModel):
    id: str
    name: str
    matched_at: Optional[dt.datetime] = None


class DonationOut(BaseModel):
    id: str
    donor_id: str
    donor_name: str
    donor_type: str
    food_name: str
    category: FoodCategory
    quantity: float
    unit: str
    description: str
    food_type: str
    storage_information: str
    temperature_requirement: TemperatureRequirement
    pickup_location: str
    pickup_area: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    distance_miles: Optional[float] = None
    pickup_deadline: dt.datetime
    status: DonationStatus
    urgency: UrgencyLevel = Field(..., description="Live urgency for active donations; snapshot otherwise.")
    priority_score: int
    hours_remaining: float
    is_expired: bool
    estimated_meals: int
    image_url: Optional[str] = None
    created_at: dt.datetime
    updated_at: dt.datetime
    claimed_by_ngo: Optional[ClaimedByNGO] = None
    matched_ngo: Optional[MatchedNGO] = Field(None, description="Set while status is 'matched'.")


class AcceptDonationRequest(APIModel):
    ngo_id: Optional[str] = Field(
        None, description="Required for admins. NGO staff always claim for their own NGO (a mismatching value is rejected)."
    )


class SchedulePickupRequest(APIModel):
    pickup_time: dt.datetime
    fleet_assigned: Optional[str] = Field(None, max_length=120)

    @field_validator("pickup_time")
    @classmethod
    def _aware(cls, v: dt.datetime) -> dt.datetime:
        return _aware(v)


class UpdateStatusRequest(APIModel):
    status: DonationStatus
    note: str = Field("", max_length=255)

    @field_validator("status", mode="before")
    @classmethod
    def _lower(cls, v):
        return v.strip().lower() if isinstance(v, str) else v


class OfferRequest(APIModel):
    ngo_id: str = Field(..., min_length=1, max_length=32)


class DeclineRequest(APIModel):
    reason: str = Field("", max_length=200)


class PickupInspectionRequest(APIModel):
    """What the collecting person checked. ``passed`` is their decision, not the platform's."""

    passed: bool
    packaging_intact: bool
    appearance_ok: bool = Field(..., description="Look and smell as expected")
    temperature_c: Optional[float] = Field(None, ge=-40, le=100)
    notes: str = Field("", max_length=500)


class DeliveryConfirmRequest(APIModel):
    recipients_served: Optional[int] = Field(None, ge=0, le=100_000, description="People served, as reported by the NGO")
    notes: str = Field("", max_length=200)


class FoodSafetyCheckOut(ORMModel):
    id: int
    stage: SafetyCheckStage
    checked_by_user_id: Optional[str] = None
    temperature_c: Optional[float] = None
    packaging_intact: bool
    appearance_ok: bool
    passed: bool
    notes: str
    created_at: dt.datetime


class StatusEventOut(ORMModel):
    from_status: Optional[DonationStatus] = None
    to_status: DonationStatus
    actor_user_id: Optional[str] = None
    note: str
    created_at: dt.datetime


class MessageOut(BaseModel):
    message: str


# --------------------------------------------------------------------------- AI / matching

class UrgencyAnalysisOut(BaseModel):
    priority_score: int
    urgency_level: UrgencyLevel
    hours_remaining: float
    is_expired: bool
    recommended_timeframe: str
    explanation: str
    handling_considerations: list[str]
    safety_warnings: list[str]
    suggested_action: str
    source: str


class ScoreBreakdown(BaseModel):
    proximity_score: int = Field(..., description="0-30")
    category_score: int = Field(..., description="0-30")
    capacity_score: int = Field(..., description="0-20")
    fleet_score: int = Field(..., description="0-20")


class NGOMatchOut(BaseModel):
    ngo_id: str
    ngo_name: str
    match_score: int
    score_breakdown: ScoreBreakdown
    explanation: str
    is_recommended: bool
    eligible: bool
    ineligibility_reasons: list[str]
    distance_km: Optional[float] = None
    distance_source: Literal["coordinates", "donor_reported", "unknown"]
    eta_minutes: Optional[int] = None
    remaining_capacity_meals: int
    source: str


# --------------------------------------------------------------------------- statistics & admin

class DashboardStats(BaseModel):
    active_donations: int
    pending_pickups: int
    completed_rescues: int
    total_meals_capacity: int
    total_carbon_offset_kg: float


class ImpactStats(BaseModel):
    meals_rescued: int
    food_rescued_kg: float
    carbon_offset_kg: float
    active_donors: int
    active_ngos: int
    rescue_success_rate: float


class ExpirySweepResult(BaseModel):
    expired_count: int
    donation_ids: list[str]


class NotificationOut(ORMModel):
    id: str
    donation_id: Optional[str] = None
    kind: str
    title: str
    body: str
    created_at: dt.datetime
    read_at: Optional[dt.datetime] = None


class NotificationList(BaseModel):
    items: list[NotificationOut]
    unread_count: int


class MarkAllReadResult(BaseModel):
    updated: int


class UploadedImageOut(ORMModel):
    id: str
    url: str
    content_type: str
    size_bytes: int
