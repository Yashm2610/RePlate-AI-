"""Sessions (refresh tokens), email verification and password reset.

All tokens handed to clients are random and opaque; the database stores only
their SHA-256 hashes, so a database leak does not yield usable tokens.
"""
from __future__ import annotations

import datetime as dt
import logging

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from ..config import settings
from ..database import utcnow
from ..exceptions import DomainValidationError, UnauthorizedError
from ..mailer import send_mail
from ..models.models import AuthToken, RefreshToken, User, new_id
from ..schemas.schemas import TokenResponse, UserOut
from ..security import create_access_token, hash_opaque_token, hash_password, new_opaque_token

logger = logging.getLogger("replate.sessions")

VERIFY_EMAIL = "verify_email"
RESET_PASSWORD = "reset_password"


# --------------------------------------------------------------------------- refresh tokens

def _issue_refresh(db: Session, user: User, family_id: str, user_agent: str | None) -> tuple[str, int]:
    raw, digest = new_opaque_token()
    lifetime = dt.timedelta(days=settings.refresh_token_days)
    db.add(RefreshToken(
        user_id=user.id,
        family_id=family_id,
        token_hash=digest,
        expires_at=utcnow() + lifetime,
        user_agent=(user_agent or "")[:255] or None,
    ))
    return raw, int(lifetime.total_seconds())


def start_session(db: Session, user: User, user_agent: str | None = None) -> TokenResponse:
    """Issue an access token plus the first refresh token of a new family. Commits."""
    refresh, refresh_ttl = _issue_refresh(db, user, new_id("FAM"), user_agent)
    db.commit()
    access, ttl = create_access_token(user.id, user.role.value, user.token_version)
    return TokenResponse(access_token=access, expires_in=ttl, refresh_token=refresh,
                         refresh_expires_in=refresh_ttl, user=UserOut.model_validate(user))


def _revoke_family(db: Session, family_id: str) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


def rotate(db: Session, raw_token: str, user_agent: str | None = None) -> TokenResponse:
    invalid = UnauthorizedError("Session expired. Please sign in again.", code="invalid_refresh_token")
    token = db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == hash_opaque_token(raw_token))
    ).scalar_one_or_none()
    if token is None:
        raise invalid
    if token.revoked_at is not None:
        # A rotated token was presented again: assume theft, end the whole session family.
        _revoke_family(db, token.family_id)
        db.commit()
        logger.warning("Refresh token reuse detected for user %s (family %s)", token.user_id, token.family_id)
        raise UnauthorizedError("Session revoked. Please sign in again.", code="refresh_token_reused")
    if token.expires_at <= utcnow():
        raise invalid
    user = db.get(User, token.user_id)
    if user is None or not user.is_active:
        raise invalid

    # Compare-and-set so two concurrent refreshes with the same token can't both succeed.
    result = db.execute(
        update(RefreshToken)
        .where(RefreshToken.id == token.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )
    if result.rowcount != 1:
        db.rollback()
        raise UnauthorizedError("Session revoked. Please sign in again.", code="refresh_token_reused")
    refresh, refresh_ttl = _issue_refresh(db, user, token.family_id, user_agent)
    db.commit()
    access, ttl = create_access_token(user.id, user.role.value, user.token_version)
    return TokenResponse(access_token=access, expires_in=ttl, refresh_token=refresh,
                         refresh_expires_in=refresh_ttl, user=UserOut.model_validate(user))


def logout(db: Session, raw_token: str) -> None:
    """Revoke the session family the token belongs to. Unknown tokens are ignored."""
    token = db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == hash_opaque_token(raw_token))
    ).scalar_one_or_none()
    if token is not None:
        _revoke_family(db, token.family_id)
        db.commit()


def logout_everywhere(db: Session, user: User) -> None:
    """Revoke every refresh token and invalidate every outstanding access token."""
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )
    user.token_version += 1
    db.commit()


# --------------------------------------------------------------------------- one-time tokens

def _issue_one_time(db: Session, user: User, purpose: str, lifetime: dt.timedelta) -> str:
    # Only the newest token of a purpose is valid.
    db.execute(
        update(AuthToken)
        .where(AuthToken.user_id == user.id, AuthToken.purpose == purpose, AuthToken.used_at.is_(None))
        .values(used_at=utcnow())
    )
    raw, digest = new_opaque_token()
    db.add(AuthToken(user_id=user.id, purpose=purpose, token_hash=digest, expires_at=utcnow() + lifetime))
    return raw


def _consume_one_time(db: Session, raw: str, purpose: str) -> User:
    invalid = DomainValidationError("This link is invalid or has expired.", code="invalid_token")
    token = db.execute(
        select(AuthToken).where(AuthToken.token_hash == hash_opaque_token(raw), AuthToken.purpose == purpose)
    ).scalar_one_or_none()
    if token is None or token.used_at is not None or token.expires_at <= utcnow():
        raise invalid
    result = db.execute(
        update(AuthToken).where(AuthToken.id == token.id, AuthToken.used_at.is_(None)).values(used_at=utcnow())
    )
    if result.rowcount != 1:
        db.rollback()
        raise invalid
    user = db.get(User, token.user_id)
    if user is None or not user.is_active:
        raise invalid
    return user


def send_verification_email(db: Session, user: User) -> bool:
    """Issue a verification token and email it. Commits. Returns mail delivery status."""
    if user.email_verified:
        return True
    raw = _issue_one_time(db, user, VERIFY_EMAIL, dt.timedelta(hours=settings.email_verification_hours))
    db.commit()
    link = f"{settings.frontend_url}/?verify_email={raw}"
    return send_mail(
        user.email,
        "Verify your RePlate AI email address",
        f"Hi {user.name},\n\nConfirm your email address to activate your RePlate AI account:\n\n{link}\n\n"
        f"This link expires in {settings.email_verification_hours} hours. "
        "If you did not create an account, you can ignore this message.\n",
    )


def verify_email(db: Session, raw: str) -> User:
    user = _consume_one_time(db, raw, VERIFY_EMAIL)
    if user.email_verified_at is None:
        user.email_verified_at = utcnow()
    db.commit()
    return user


def request_password_reset(db: Session, email: str) -> None:
    """Always succeeds silently so the response never reveals whether an account exists."""
    user = db.execute(select(User).where(func.lower(User.email) == email.strip().lower())).scalar_one_or_none()
    if user is None or not user.is_active:
        return
    raw = _issue_one_time(db, user, RESET_PASSWORD, dt.timedelta(minutes=settings.password_reset_minutes))
    db.commit()
    link = f"{settings.frontend_url}/?reset_password={raw}"
    send_mail(
        user.email,
        "Reset your RePlate AI password",
        f"Hi {user.name},\n\nSomeone asked to reset the password for this account. "
        f"Choose a new password here:\n\n{link}\n\nThis link expires in {settings.password_reset_minutes} minutes "
        "and can be used once. If this wasn't you, ignore this message; your password is unchanged.\n",
    )


def confirm_password_reset(db: Session, raw: str, new_password: str) -> None:
    user = _consume_one_time(db, raw, RESET_PASSWORD)
    user.password_hash = hash_password(new_password)
    # Receiving the reset link proves control of the mailbox.
    if user.email_verified_at is None:
        user.email_verified_at = utcnow()
    db.flush()
    logout_everywhere(db, user)  # commits
    logger.info("Password reset completed for user %s", user.id)
