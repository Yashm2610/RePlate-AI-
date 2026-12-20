"""Optional Redis connection.

Redis is an accelerator, never a dependency of a donation transaction: when
``REDIS_URL`` is unset or Redis is unreachable, callers fall back to in-process
behaviour. Short timeouts keep a dead Redis from slowing requests down.
"""
from __future__ import annotations

import logging
import time
from typing import Optional

from .config import settings

logger = logging.getLogger("replate.redis")

_client = None
_down_until = 0.0
RETRY_AFTER_SECONDS = 30


def get_redis():
    """Return a connected client, or None (not configured / recently failed)."""
    global _client, _down_until
    if not settings.redis_url:
        return None
    if time.monotonic() < _down_until:
        return None
    if _client is None:
        import redis

        _client = redis.Redis.from_url(
            settings.redis_url, socket_connect_timeout=0.5, socket_timeout=0.5, decode_responses=True
        )
    return _client


def mark_down(exc: Exception) -> None:
    """Called after a Redis error: skip Redis for a while instead of failing every request."""
    global _down_until
    if time.monotonic() >= _down_until:
        logger.warning("Redis unavailable (%s); using in-process fallback for %ss", exc, RETRY_AFTER_SECONDS)
    _down_until = time.monotonic() + RETRY_AFTER_SECONDS


def reset() -> None:
    global _client, _down_until
    _client = None
    _down_until = 0.0


def ping() -> Optional[bool]:
    """True/False if configured, None if Redis is not configured."""
    if not settings.redis_url:
        return None
    client = get_redis()
    if client is None:
        return False
    try:
        return bool(client.ping())
    except Exception as exc:  # noqa: BLE001
        mark_down(exc)
        return False
