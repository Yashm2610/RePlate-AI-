"""FastAPI dependencies for authentication and role-based authorization."""
from __future__ import annotations

from typing import Callable

import jwt
from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .exceptions import ForbiddenError, UnauthorizedError
from .models.enums import UserRole
from .models.models import User
from .security import decode_access_token

# tokenUrl powers the "Authorize" button in Swagger UI.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/token", auto_error=False)


def get_current_user(token: str | None = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    return user_from_access_token(db, token)


def user_from_access_token(db: Session, token: str | None) -> User:
    """Validate an access token and return its active user (also used by the WebSocket)."""
    if not token:
        raise UnauthorizedError("Authentication required.", code="not_authenticated")
    try:
        payload = decode_access_token(token)
    except jwt.ExpiredSignatureError:
        raise UnauthorizedError("Session expired. Please sign in again.", code="token_expired")
    except jwt.PyJWTError:
        raise UnauthorizedError("Invalid authentication token.", code="invalid_token")

    user = db.get(User, payload["sub"])
    if user is None or not user.is_active:
        raise UnauthorizedError("Account not found or disabled.", code="invalid_token")
    if payload.get("ver", 0) != user.token_version:
        # Password reset or "log out everywhere" happened after this token was issued.
        raise UnauthorizedError("Session revoked. Please sign in again.", code="token_revoked")
    return user


def require_roles(*roles: UserRole) -> Callable[..., User]:
    """Dependency factory: ``Depends(require_roles(UserRole.ADMIN))``."""
    allowed = set(roles)

    def _checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            names = " or ".join(sorted(r.value for r in allowed))
            raise ForbiddenError(f"This action requires the {names} role.", code="insufficient_role")
        if settings.require_email_verification and not user.email_verified and user.role != UserRole.ADMIN:
            raise ForbiddenError("Please verify your email address first.", code="email_not_verified")
        return user

    return _checker
