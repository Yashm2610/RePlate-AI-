"""Centralised runtime configuration, read once from environment variables.

Plain ``os.getenv`` is used on purpose (no pydantic-settings dependency). Every
setting has a safe development default; ``ENV=production`` switches the
insecure conveniences (demo login, auto-seeding, random JWT secret) off.
"""
from __future__ import annotations

import logging
import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SQLITE_PATH = BACKEND_DIR / "replate.sqlite3"

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "https://replate-ai.onrender.com",
]

logger = logging.getLogger("replate.config")


def _bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _int(name: str, default: int) -> int:
    raw = os.getenv(name)
    return int(raw) if raw and raw.strip() else default


def _normalise_db_url(url: str) -> str:
    # Render / Heroku hand out "postgres://" URLs; SQLAlchemy 2 needs an explicit driver.
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


@dataclass(frozen=True)
class Settings:
    env: str
    database_url: str
    jwt_secret: str
    jwt_algorithm: str
    access_token_minutes: int
    cors_origins: list[str]
    demo_mode: bool
    seed_on_startup: bool
    auto_migrate: bool
    enable_docs: bool
    log_level: str
    claimed_expiry_grace_minutes: int
    jwt_secret_is_ephemeral: bool = field(default=False)

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


def load_settings() -> Settings:
    env = os.getenv("ENV", "development").strip().lower()
    production = env == "production"

    jwt_secret = os.getenv("JWT_SECRET", "").strip()
    ephemeral = False
    if not jwt_secret:
        if production:
            raise RuntimeError("JWT_SECRET must be set when ENV=production.")
        # Development convenience: tokens become invalid when the process restarts.
        jwt_secret = secrets.token_urlsafe(48)
        ephemeral = True
    elif len(jwt_secret) < 32:
        raise RuntimeError("JWT_SECRET must be at least 32 characters long.")

    cors_raw = os.getenv("CORS_ORIGINS", "").strip()
    cors_origins = [o.strip() for o in cors_raw.split(",") if o.strip()] or DEFAULT_CORS_ORIGINS
    if "*" in cors_origins:
        raise RuntimeError("CORS_ORIGINS must list explicit origins; '*' is not allowed.")

    return Settings(
        env=env,
        database_url=_normalise_db_url(os.getenv("DATABASE_URL", "").strip() or f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}"),
        jwt_secret=jwt_secret,
        jwt_algorithm="HS256",
        access_token_minutes=_int("ACCESS_TOKEN_MINUTES", 12 * 60),
        cors_origins=cors_origins,
        demo_mode=_bool("DEMO_MODE", not production),
        seed_on_startup=_bool("SEED_ON_STARTUP", not production),
        auto_migrate=_bool("AUTO_MIGRATE", True),
        enable_docs=_bool("ENABLE_DOCS", not production),
        log_level=os.getenv("LOG_LEVEL", "INFO").upper(),
        claimed_expiry_grace_minutes=_int("CLAIMED_EXPIRY_GRACE_MINUTES", 30),
        jwt_secret_is_ephemeral=ephemeral,
    )


settings = load_settings()
