"""Relational model for RePlate AI.

Entity overview::

    NGO 1──* NGOCategory           (accepted food categories, normalised)
    NGO 1──* User (role=ngo)       (staff accounts acting for an NGO)
    User 1──* Donation             (role=donor; donations they posted)
    Donation 1──0..1 DonationRequest  (the NGO claim; unique per donation)
    Donation 1──0..1 RescueRecord     (impact record written on completion)
    Donation 1──* DonationStatusEvent (append-only lifecycle audit trail)

Table and column names of the original schema are kept so existing API
consumers and seed data map one-to-one.
"""
from __future__ import annotations

import datetime as dt
import uuid
from typing import Iterable, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Enum as SAEnum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database import Base, UTCDateTime, utcnow
from .enums import (
    DonationStatus,
    FoodCategory,
    SafetyCheckStage,
    NGOAvailability,
    TemperatureRequirement,
    UrgencyLevel,
    UserRole,
    VerificationStatus,
)


def new_id(prefix: str) -> str:
    """Collision-resistant public identifier (48 random bits), e.g. ``DON-1A2B3C4D5E6F``."""
    return f"{prefix}-{uuid.uuid4().hex[:12].upper()}"


def enum_column(enum_cls, name: str) -> SAEnum:
    """Portable enum: VARCHAR + CHECK constraint (no native PG enum to migrate)."""
    return SAEnum(
        enum_cls,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=32,
        values_callable=lambda e: [m.value for m in e],
        validate_strings=True,
    )


class TimestampMixin:
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False)
    updated_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, onupdate=utcnow, nullable=False)


class NGO(TimestampMixin, Base):
    __tablename__ = "ngos"
    __table_args__ = (
        CheckConstraint("daily_quota_meals > 0", name="daily_quota_positive"),
        CheckConstraint("active_drivers >= 0", name="drivers_non_negative"),
        CheckConstraint("rating >= 0 AND rating <= 5", name="rating_range"),
        CheckConstraint("latitude IS NULL OR (latitude >= -90 AND latitude <= 90)", name="latitude_range"),
        CheckConstraint("longitude IS NULL OR (longitude >= -180 AND longitude <= 180)", name="longitude_range"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("NGO"))
    name: Mapped[str] = mapped_column(String(160), nullable=False, unique=True)
    contact_person: Mapped[str] = mapped_column(String(120), nullable=False, default="Director")
    phone: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    address: Mapped[str] = mapped_column(String(255), nullable=False)
    latitude: Mapped[Optional[float]] = mapped_column(Float)
    longitude: Mapped[Optional[float]] = mapped_column(Float)
    capacity: Mapped[str] = mapped_column(String(60), nullable=False)  # display label, e.g. "800 meals/day"
    daily_quota_meals: Mapped[int] = mapped_column(Integer, nullable=False, default=800)
    availability: Mapped[NGOAvailability] = mapped_column(
        enum_column(NGOAvailability, "ngo_availability"), nullable=False, default=NGOAvailability.ACTIVE
    )
    active_drivers: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    refrigerated_fleet: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    fleet_assigned: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    rating: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    verification_status: Mapped[VerificationStatus] = mapped_column(
        enum_column(VerificationStatus, "verification_status"), nullable=False, default=VerificationStatus.PENDING, index=True
    )

    category_links: Mapped[list["NGOCategory"]] = relationship(
        back_populates="ngo", cascade="all, delete-orphan", lazy="selectin"
    )
    users: Mapped[list["User"]] = relationship(back_populates="ngo")
    requests: Mapped[list["DonationRequest"]] = relationship(back_populates="ngo")
    rescue_records: Mapped[list["RescueRecord"]] = relationship(back_populates="ngo")

    # Compatibility shim: callers may still read/write a list or "a,b,c" string.
    @property
    def accepted_categories(self) -> list[FoodCategory]:
        order = list(FoodCategory)
        return sorted((link.category for link in self.category_links), key=order.index)

    @accepted_categories.setter
    def accepted_categories(self, value: str | Iterable[str | FoodCategory]) -> None:
        items = value.split(",") if isinstance(value, str) else value
        seen: list[FoodCategory] = []
        for item in items:
            cat = FoodCategory(item.strip() if isinstance(item, str) else item)
            if cat not in seen:
                seen.append(cat)
        self.category_links = [NGOCategory(category=c) for c in seen]

    @property
    def is_verified(self) -> bool:
        return self.verification_status == VerificationStatus.VERIFIED


class NGOCategory(Base):
    __tablename__ = "ngo_categories"

    ngo_id: Mapped[str] = mapped_column(ForeignKey("ngos.id", ondelete="CASCADE"), primary_key=True)
    category: Mapped[FoodCategory] = mapped_column(enum_column(FoodCategory, "food_category"), primary_key=True)

    ngo: Mapped[NGO] = relationship(back_populates="category_links")


class User(TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        # NGO staff must belong to an NGO; other roles must not.
        CheckConstraint(
            "(role = 'ngo' AND ngo_id IS NOT NULL) OR (role != 'ngo' AND ngo_id IS NULL)",
            name="ngo_link_matches_role",
        ),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("USR"))
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(254), nullable=False, unique=True, index=True)
    # NULL means the account cannot sign in with a password (e.g. demo seed accounts).
    password_hash: Mapped[Optional[str]] = mapped_column(String(255))
    role: Mapped[UserRole] = mapped_column(enum_column(UserRole, "user_role"), nullable=False)
    organization: Mapped[str] = mapped_column(String(160), nullable=False)
    ngo_id: Mapped[Optional[str]] = mapped_column(ForeignKey("ngos.id", ondelete="RESTRICT"), index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # NULL until the user follows the verification link sent by email.
    email_verified_at: Mapped[Optional[dt.datetime]] = mapped_column(UTCDateTime())
    # Embedded in every access token; bumping it invalidates all outstanding access
    # tokens (password reset, "log out everywhere") without a token blacklist.
    token_version: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")

    ngo: Mapped[Optional[NGO]] = relationship(back_populates="users")
    donations: Mapped[list["Donation"]] = relationship(back_populates="donor")

    @property
    def email_verified(self) -> bool:
        return self.email_verified_at is not None


class RefreshToken(Base):
    """Opaque, rotating refresh token; only its SHA-256 hash is stored.

    Tokens descending from one sign-in share a ``family_id``. Presenting a token
    that was already rotated (reuse) revokes the whole family, limiting the
    damage a stolen refresh token can do.
    """

    __tablename__ = "refresh_tokens"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("RTK"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    family_id: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), nullable=False, default=utcnow)
    expires_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), nullable=False)
    revoked_at: Mapped[Optional[dt.datetime]] = mapped_column(UTCDateTime())
    user_agent: Mapped[Optional[str]] = mapped_column(String(255))


class AuthToken(Base):
    """Single-use token for email verification or password reset (hash stored only)."""

    __tablename__ = "auth_tokens"
    __table_args__ = (
        CheckConstraint("purpose IN ('verify_email', 'reset_password')", name="purpose_valid"),
        Index("ix_auth_tokens_user_purpose", "user_id", "purpose"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("ATK"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    purpose: Mapped[str] = mapped_column(String(32), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), nullable=False, default=utcnow)
    expires_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), nullable=False)
    used_at: Mapped[Optional[dt.datetime]] = mapped_column(UTCDateTime())


class Donation(TimestampMixin, Base):
    __tablename__ = "donations"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="quantity_positive"),
        CheckConstraint("estimated_meals >= 0", name="meals_non_negative"),
        CheckConstraint("distance_miles IS NULL OR distance_miles >= 0", name="distance_non_negative"),
        CheckConstraint("latitude IS NULL OR (latitude >= -90 AND latitude <= 90)", name="latitude_range"),
        CheckConstraint("longitude IS NULL OR (longitude >= -180 AND longitude <= 180)", name="longitude_range"),
        Index("ix_donations_status_deadline", "status", "pickup_deadline"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("DON"))
    donor_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    donor_name: Mapped[str] = mapped_column(String(160), nullable=False)  # snapshot of the posting organisation
    donor_type: Mapped[str] = mapped_column(String(60), nullable=False, default="Commercial Kitchen")
    food_name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[FoodCategory] = mapped_column(enum_column(FoodCategory, "food_category"), nullable=False)
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(60), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    food_type: Mapped[str] = mapped_column(String(60), nullable=False, default="Prepared")
    storage_information: Mapped[str] = mapped_column(Text, nullable=False, default="")
    temperature_requirement: Mapped[TemperatureRequirement] = mapped_column(
        enum_column(TemperatureRequirement, "temperature_requirement"), nullable=False, default=TemperatureRequirement.AMBIENT
    )
    pickup_location: Mapped[str] = mapped_column(String(255), nullable=False)
    pickup_area: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    latitude: Mapped[Optional[float]] = mapped_column(Float)
    longitude: Mapped[Optional[float]] = mapped_column(Float)
    distance_miles: Mapped[Optional[float]] = mapped_column(Float)  # donor-reported fallback when no coordinates
    pickup_deadline: Mapped[dt.datetime] = mapped_column(UTCDateTime(), nullable=False, index=True)
    status: Mapped[DonationStatus] = mapped_column(
        enum_column(DonationStatus, "donation_status"), nullable=False, default=DonationStatus.AVAILABLE
    )
    # Snapshot taken at creation; API responses recompute urgency live for active donations.
    urgency: Mapped[UrgencyLevel] = mapped_column(enum_column(UrgencyLevel, "urgency_level"), nullable=False)
    estimated_meals: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    image_url: Mapped[Optional[str]] = mapped_column(String(1024))
    # Set while status == matched: the one NGO this donation is offered to.
    matched_ngo_id: Mapped[Optional[str]] = mapped_column(ForeignKey("ngos.id", ondelete="SET NULL"), index=True)
    matched_at: Mapped[Optional[dt.datetime]] = mapped_column(UTCDateTime())

    donor: Mapped[User] = relationship(back_populates="donations")
    matched_ngo: Mapped[Optional["NGO"]] = relationship(foreign_keys=[matched_ngo_id])
    safety_checks: Mapped[list["FoodSafetyCheck"]] = relationship(
        back_populates="donation", cascade="all, delete-orphan", order_by="FoodSafetyCheck.id"
    )
    claim: Mapped[Optional["DonationRequest"]] = relationship(
        back_populates="donation", uselist=False, cascade="all, delete-orphan"
    )
    rescue_record: Mapped[Optional["RescueRecord"]] = relationship(
        back_populates="donation", uselist=False, cascade="all, delete-orphan"
    )
    events: Mapped[list["DonationStatusEvent"]] = relationship(
        back_populates="donation", cascade="all, delete-orphan", order_by="DonationStatusEvent.id"
    )


class DonationRequest(TimestampMixin, Base):
    """An NGO's claim on a donation. At most one per donation (unique FK)."""

    __tablename__ = "donation_requests"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("REQ"))
    donation_id: Mapped[str] = mapped_column(
        ForeignKey("donations.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    ngo_id: Mapped[str] = mapped_column(ForeignKey("ngos.id", ondelete="RESTRICT"), nullable=False, index=True)
    claimed_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    pickup_time: Mapped[Optional[dt.datetime]] = mapped_column(UTCDateTime())
    fleet_assigned: Mapped[Optional[str]] = mapped_column(String(120))

    donation: Mapped[Donation] = relationship(back_populates="claim")
    ngo: Mapped[NGO] = relationship(back_populates="requests")


class RescueRecord(Base):
    __tablename__ = "rescue_records"
    __table_args__ = (
        CheckConstraint("quantity_rescued > 0", name="quantity_positive"),
        CheckConstraint("meals_rescued >= 0", name="meals_non_negative"),
        CheckConstraint("carbon_saved_kg >= 0", name="carbon_non_negative"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("REC"))
    donation_id: Mapped[str] = mapped_column(
        ForeignKey("donations.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    ngo_id: Mapped[str] = mapped_column(ForeignKey("ngos.id", ondelete="RESTRICT"), nullable=False, index=True)
    quantity_rescued: Mapped[float] = mapped_column(Float, nullable=False)
    food_rescued_kg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    meals_rescued: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    carbon_saved_kg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    completed_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False, index=True)
    # Reported by the NGO when confirming delivery; never estimated.
    recipients_served: Mapped[Optional[int]] = mapped_column(Integer)

    donation: Mapped[Donation] = relationship(back_populates="rescue_record")
    ngo: Mapped[NGO] = relationship(back_populates="rescue_records")


class DonationStatusEvent(Base):
    """Append-only audit trail of every lifecycle transition."""

    __tablename__ = "donation_status_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    donation_id: Mapped[str] = mapped_column(
        ForeignKey("donations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    from_status: Mapped[Optional[DonationStatus]] = mapped_column(enum_column(DonationStatus, "from_status_value"))
    to_status: Mapped[DonationStatus] = mapped_column(enum_column(DonationStatus, "to_status_value"), nullable=False)
    actor_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    note: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False)

    donation: Mapped[Donation] = relationship(back_populates="events")


class FoodSafetyCheck(Base):
    """A human inspection recorded at pickup or delivery. The platform never
    decides food is safe on its own; these rows record what a person checked."""

    __tablename__ = "food_safety_checks"
    __table_args__ = (
        CheckConstraint("temperature_c IS NULL OR (temperature_c >= -40 AND temperature_c <= 100)", name="temperature_range"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    donation_id: Mapped[str] = mapped_column(ForeignKey("donations.id", ondelete="CASCADE"), nullable=False, index=True)
    stage: Mapped[SafetyCheckStage] = mapped_column(enum_column(SafetyCheckStage, "safety_check_stage"), nullable=False)
    checked_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    temperature_c: Mapped[Optional[float]] = mapped_column(Float)
    packaging_intact: Mapped[bool] = mapped_column(Boolean, nullable=False)
    appearance_ok: Mapped[bool] = mapped_column(Boolean, nullable=False)
    passed: Mapped[bool] = mapped_column(Boolean, nullable=False)
    notes: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False)

    donation: Mapped[Donation] = relationship(back_populates="safety_checks")


class Notification(Base):
    """An in-app message for one user, written in the same transaction as the
    change it describes (so it can never be lost or sent for a rolled-back change)."""

    __tablename__ = "notifications"
    __table_args__ = (Index("ix_notifications_user_unread", "user_id", "read_at"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("NTF"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    donation_id: Mapped[Optional[str]] = mapped_column(ForeignKey("donations.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    body: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False, index=True)
    read_at: Mapped[Optional[dt.datetime]] = mapped_column(UTCDateTime())


class OutboxEvent(Base):
    """Transactional outbox: events committed atomically with the business change.

    Consumers (the WebSocket dispatcher now; Celery/n8n later) read rows in id
    order and keep their own cursor, so a consumer being down never blocks or
    loses a donation transaction.
    """

    __tablename__ = "outbox_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    topic: Mapped[str] = mapped_column(String(64), nullable=False)
    payload: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False, index=True)


class ConsumerCursor(Base):
    """How far each outbox consumer (worker, webhook sender, ...) has read.

    Advanced in the same transaction as the consumer's own writes, so delivery
    is at-least-once and resumes exactly where it stopped after a crash.
    """

    __tablename__ = "consumer_cursors"

    name: Mapped[str] = mapped_column(String(64), primary_key=True)
    last_event_id: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, onupdate=utcnow, nullable=False)


class WebhookDelivery(Base):
    """One outbox event to one webhook URL. Unique per (event, url), so an
    event is never queued twice even if the consumer replays a batch."""

    __tablename__ = "webhook_deliveries"
    __table_args__ = (
        UniqueConstraint("event_id", "url"),
        Index("ix_webhook_deliveries_due", "status", "next_attempt_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event_id: Mapped[int] = mapped_column(Integer, nullable=False)
    topic: Mapped[str] = mapped_column(String(64), nullable=False)
    url: Mapped[str] = mapped_column(String(500), nullable=False)
    payload: Mapped[dict] = mapped_column(JSON, nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")  # pending | sent | failed
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_attempt_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False)
    last_status_code: Mapped[Optional[int]] = mapped_column(Integer)
    last_error: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False)
    sent_at: Mapped[Optional[dt.datetime]] = mapped_column(UTCDateTime())


class UploadedImage(Base):
    """A stored photo. ``donation_id`` is set once a donation uses it; uploads
    never attached (or replaced) are deleted by the cleanup job."""

    __tablename__ = "uploaded_images"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("IMG"))
    key: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    url: Mapped[str] = mapped_column(String(1024), nullable=False, index=True)
    owner_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    donation_id: Mapped[Optional[str]] = mapped_column(ForeignKey("donations.id", ondelete="SET NULL"), index=True)
    content_type: Mapped[str] = mapped_column(String(32), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[dt.datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False, index=True)
