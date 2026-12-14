"""Password hashing and access tokens.

* Passwords: scrypt from the standard library (memory-hard, no native
  dependency). Stored as ``scrypt$n$r$p$salt$hash`` so parameters can be
  raised later without invalidating existing hashes.
* Tokens: short-lived HS256 JWTs carrying only the user id and role. The
  user is re-loaded from the database on every request, so deactivating an
  account takes effect immediately.
"""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
import hmac
import secrets

import jwt

from .config import settings

_SCRYPT_N, _SCRYPT_R, _SCRYPT_P = 2**14, 8, 1
_SCRYPT_MAXMEM = 64 * 1024 * 1024


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def _unb64(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=_SCRYPT_N, r=_SCRYPT_R, p=_SCRYPT_P, maxmem=_SCRYPT_MAXMEM)
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored:
        return False
    try:
        scheme, n, r, p, salt, digest = stored.split("$")
        if scheme != "scrypt":
            return False
        expected = _unb64(digest)
        actual = hashlib.scrypt(
            password.encode(), salt=_unb64(salt), n=int(n), r=int(r), p=int(p), maxmem=_SCRYPT_MAXMEM, dklen=len(expected)
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(actual, expected)


# Pre-computed so failed logins for unknown emails cost the same as wrong passwords.
DUMMY_PASSWORD_HASH = hash_password(secrets.token_urlsafe(16))


def create_access_token(user_id: str, role: str, token_version: int = 0) -> tuple[str, int]:
    now = dt.datetime.now(dt.timezone.utc)
    expires_in = settings.access_token_minutes * 60
    payload = {
        "sub": user_id,
        "role": role,
        "ver": token_version,
        "iat": now,
        "exp": now + dt.timedelta(seconds=expires_in),
        "iss": "replate-ai",
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm), expires_in


def decode_access_token(token: str) -> dict:
    """Raises ``jwt.PyJWTError`` on any invalid, expired or tampered token."""
    return jwt.decode(
        token,
        settings.jwt_secret,
        algorithms=[settings.jwt_algorithm],
        issuer="replate-ai",
        options={"require": ["sub", "exp", "iat"]},
    )


def new_opaque_token() -> tuple[str, str]:
    """Random URL-safe token and the SHA-256 hex digest that is stored instead of it.

    256 bits of entropy make a fast hash appropriate here (unlike passwords).
    """
    raw = secrets.token_urlsafe(32)
    return raw, hash_opaque_token(raw)


def hash_opaque_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()
