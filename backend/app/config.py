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
    jwt_secret: str = field(repr=False)
    jwt_algorithm: str
    access_token_minutes: int
    cors_origins: list[str]
    demo_mode: bool
    seed_on_startup: bool
    auto_migrate: bool
    enable_docs: bool
    log_level: str
    claimed_expiry_grace_minutes: int
    refresh_token_days: int = 14
    email_verification_hours: int = 48
    password_reset_minutes: int = 60
    require_email_verification: bool = False
    frontend_url: str = "http://localhost:5173"
    mail_backend: str = "console"  # console | file | smtp | memory (tests)
    mail_from: str = "RePlate AI <no-reply@replate.local>"
    mail_file_dir: str = ""
    realtime_enabled: bool = True
    redis_url: str = ""
    webhook_urls: tuple = ()
    webhook_secret: str = field(default="", repr=False)
    webhook_topics: tuple = ("donation.changed",)
    webhook_max_attempts: int = 8
    celery_broker_url: str = ""
    reminder_minutes_before_deadline: int = 60
    notification_emails: bool = False
    outbox_poll_seconds: float = 1.0
    outbox_retention_hours: int = 72
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = field(default="", repr=False)
    smtp_starttls: bool = True
    login_max_attempts: int = 5
    login_window_seconds: int = 300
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
        access_token_minutes=_int("ACCESS_TOKEN_MINUTES", 15),
        cors_origins=cors_origins,
        demo_mode=_bool("DEMO_MODE", not production),
        seed_on_startup=_bool("SEED_ON_STARTUP", not production),
        auto_migrate=_bool("AUTO_MIGRATE", True),
        enable_docs=_bool("ENABLE_DOCS", not production),
        log_level=os.getenv("LOG_LEVEL", "INFO").upper(),
        claimed_expiry_grace_minutes=_int("CLAIMED_EXPIRY_GRACE_MINUTES", 30),
        refresh_token_days=_int("REFRESH_TOKEN_DAYS", 14),
        email_verification_hours=_int("EMAIL_VERIFICATION_HOURS", 48),
        password_reset_minutes=_int("PASSWORD_RESET_MINUTES", 60),
        require_email_verification=_bool("REQUIRE_EMAIL_VERIFICATION", production),
        frontend_url=os.getenv("FRONTEND_URL", "http://localhost:5173").strip().rstrip("/"),
        mail_backend=os.getenv("MAIL_BACKEND", "console").strip().lower(),
        mail_from=os.getenv("MAIL_FROM", "RePlate AI <no-reply@replate.local>").strip(),
        realtime_enabled=_bool("REALTIME_ENABLED", True),
        redis_url=os.getenv("REDIS_URL", "").strip(),
        webhook_urls=tuple(u.strip() for u in os.getenv("WEBHOOK_URLS", "").split(",") if u.strip()),
        webhook_secret=os.getenv("WEBHOOK_SECRET", ""),
        webhook_topics=tuple(t.strip() for t in os.getenv("WEBHOOK_TOPICS", "donation.changed").split(",") if t.strip()),
        webhook_max_attempts=_int("WEBHOOK_MAX_ATTEMPTS", 8),
        celery_broker_url=(os.getenv("CELERY_BROKER_URL", "").strip() or os.getenv("REDIS_URL", "").strip()),
        reminder_minutes_before_deadline=_int("REMINDER_MINUTES_BEFORE_DEADLINE", 60),
        notification_emails=_bool("NOTIFICATION_EMAILS", False),
        outbox_poll_seconds=float(os.getenv("OUTBOX_POLL_SECONDS", "1.0")),
        outbox_retention_hours=_int("OUTBOX_RETENTION_HOURS", 72),
        mail_file_dir=os.getenv("MAIL_FILE_DIR", str(BACKEND_DIR / "outbox_mail")).strip(),
        smtp_host=os.getenv("SMTP_HOST", "").strip(),
        smtp_port=_int("SMTP_PORT", 587),
        smtp_username=os.getenv("SMTP_USERNAME", "").strip(),
        smtp_password=os.getenv("SMTP_PASSWORD", ""),
        smtp_starttls=_bool("SMTP_STARTTLS", True),
        login_max_attempts=_int("LOGIN_MAX_ATTEMPTS", 5),
        login_window_seconds=_int("LOGIN_WINDOW_SECONDS", 300),
        jwt_secret_is_ephemeral=ephemeral,
    )


settings = load_settings()

if settings.mail_backend not in {"console", "file", "smtp", "memory"}:
    raise RuntimeError("MAIL_BACKEND must be one of: console, file, smtp, memory.")
if settings.mail_backend == "smtp" and not settings.smtp_host:
    raise RuntimeError("MAIL_BACKEND=smtp requires SMTP_HOST.")
if settings.webhook_urls:
    if len(settings.webhook_secret) < 16:
        raise RuntimeError("WEBHOOK_URLS requires WEBHOOK_SECRET (at least 16 characters) to sign deliveries.")
    for _url in settings.webhook_urls:
        if not _url.startswith(("https://", "http://")):
            raise RuntimeError(f"WEBHOOK_URLS entries must be http(s) URLs: {_url!r}")
        if settings.is_production and _url.startswith("http://"):
            raise RuntimeError("Webhooks must use https:// in production.")
