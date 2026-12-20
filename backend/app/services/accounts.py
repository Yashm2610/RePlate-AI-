"""User registration, authentication and NGO administration."""
from __future__ import annotations

import logging

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..exceptions import ConflictError, ForbiddenError, NotFoundError, UnauthorizedError
from ..models.enums import NGOAvailability, UserRole, VerificationStatus
from ..models.models import NGO, User
from ..schemas.schemas import NGOUpdate, RegisterRequest
from ..security import DUMMY_PASSWORD_HASH, hash_password, verify_password

logger = logging.getLogger("replate.accounts")

# Seeded accounts used by POST /api/auth/demo-login (DEMO_MODE only).
DEMO_ACCOUNTS = {
    UserRole.DONOR: "user-donor-01",
    UserRole.NGO: "user-ngo-01",
    UserRole.ADMIN: "user-admin-01",
}


def register_user(db: Session, data: RegisterRequest) -> User:
    if db.execute(select(User.id).where(func.lower(User.email) == data.email)).first():
        raise ConflictError("An account with this email already exists.", code="email_taken")

    ngo = None
    if data.role == UserRole.NGO:
        if db.execute(select(NGO.id).where(func.lower(NGO.name) == data.organization.lower())).first():
            raise ConflictError("An NGO with this name is already registered.", code="ngo_name_taken")
        n = data.ngo
        ngo = NGO(
            name=data.organization,
            contact_person=n.contact_person,
            phone=n.phone,
            address=n.address,
            latitude=n.latitude,
            longitude=n.longitude,
            capacity=f"{n.capacity_meals_per_day:,} meals/day",
            daily_quota_meals=n.capacity_meals_per_day,
            refrigerated_fleet=n.refrigerated_fleet,
            active_drivers=n.active_drivers,
            availability=NGOAvailability.ACTIVE,
            verification_status=VerificationStatus.PENDING,  # admin must verify before it can claim
            rating=0.0,
        )
        ngo.accepted_categories = n.accepted_categories
        db.add(ngo)
        db.flush()

    user = User(
        name=data.name,
        email=data.email,
        password_hash=hash_password(data.password),
        role=data.role,
        organization=data.organization,
        ngo_id=ngo.id if ngo else None,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ConflictError("An account with these details already exists.", code="email_taken")
    logger.info("Registered %s account %s", user.role.value, user.id)
    return user


def authenticate(db: Session, email: str, password: str) -> User:
    user = db.execute(select(User).where(func.lower(User.email) == email.strip().lower())).scalar_one_or_none()
    # Always run one hash verification so response time doesn't reveal whether the email exists.
    valid = verify_password(password, user.password_hash if user else DUMMY_PASSWORD_HASH)
    if user is None or not valid or not user.is_active:
        raise UnauthorizedError("Incorrect email or password.", code="invalid_credentials")
    return user


def demo_user(db: Session, role: UserRole) -> User:
    user = db.get(User, DEMO_ACCOUNTS[role])
    if user is None or not user.is_active:
        raise NotFoundError("Demo accounts are not seeded. Run `python seed.py`.")
    return user


def update_ngo(db: Session, ngo_id: str, data: NGOUpdate, user: User) -> NGO:
    ngo = db.get(NGO, ngo_id)
    if ngo is None:
        raise NotFoundError("NGO not found")
    if not (user.role == UserRole.ADMIN or (user.role == UserRole.NGO and user.ngo_id == ngo_id)):
        raise ForbiddenError("You can only update your own NGO profile.", code="not_ngo_member")
    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        if value is None:
            continue
        setattr(ngo, field, value)
    if "daily_quota_meals" in changes and changes["daily_quota_meals"]:
        ngo.capacity = f"{ngo.daily_quota_meals:,} meals/day"
    db.commit()
    db.refresh(ngo)
    return ngo


def set_ngo_verification(db: Session, ngo_id: str, status: VerificationStatus) -> NGO:
    ngo = db.get(NGO, ngo_id)
    if ngo is None:
        raise NotFoundError("NGO not found")
    ngo.verification_status = status
    db.commit()
    db.refresh(ngo)
    logger.info("NGO %s verification set to %s", ngo_id, status.value)
    return ngo
