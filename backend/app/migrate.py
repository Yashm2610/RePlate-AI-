"""Programmatic Alembic upgrade, run at startup when AUTO_MIGRATE=true.

Running migrations on boot keeps single-instance deployments (Render free tier
has no pre-deploy hook) simple. For multi-instance deployments set
AUTO_MIGRATE=false and run ``alembic upgrade head`` as a release step instead.
"""
from __future__ import annotations

import logging
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from .config import BACKEND_DIR, settings
from .database import engine

logger = logging.getLogger("replate.migrate")


def alembic_config() -> Config:
    cfg = Config(str(Path(BACKEND_DIR) / "alembic.ini"))
    cfg.set_main_option("script_location", str(Path(BACKEND_DIR) / "migrations"))
    # configparser treats '%' as interpolation (e.g. URL-encoded passwords), so escape it.
    cfg.set_main_option("sqlalchemy.url", settings.database_url.replace("%", "%%"))
    cfg.attributes["skip_logging_config"] = True  # keep the app's logging setup
    return cfg


def upgrade_database() -> None:
    tables = set(inspect(engine).get_table_names())
    if "donations" in tables and "alembic_version" not in tables:
        raise RuntimeError(
            "This database was created by the pre-migration version of RePlate (no 'alembic_version' table). "
            "Point DATABASE_URL at a new database, or delete the old SQLite file, then restart."
        )
    logger.info("Applying database migrations...")
    command.upgrade(alembic_config(), "head")
