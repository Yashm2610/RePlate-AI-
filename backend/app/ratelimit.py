"""Small sliding-window rate limiter for authentication endpoints.

When ``REDIS_URL`` is set the window lives in Redis (a sorted set per key), so
the limit holds across all API workers and replicas. Without Redis, or while it
is unreachable, each process keeps its own in-memory window (the limit is then
per process). Only failed attempts are counted, so legitimate users are not
locked out by successful use.
"""
from __future__ import annotations

import math
import threading
import time
import uuid
from collections import defaultdict, deque

from . import redis_client
from .exceptions import TooManyRequestsError


class SlidingWindowLimiter:
    def __init__(self, max_events: int, window_seconds: int, name: str = "default"):
        self.name = name
        self.max_events = max_events
        self.window = window_seconds
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float]:
        q = self._events[key]
        while q and q[0] <= now - self.window:
            q.popleft()
        return q

    # ------------------------------------------------------------- redis backend
    def _rkey(self, key: str) -> str:
        return f"replate:rl:{self.name}:{key}"

    def _redis_count(self, client, key: str, now: float) -> tuple[int, float]:
        rk = self._rkey(key)
        pipe = client.pipeline()
        pipe.zremrangebyscore(rk, 0, now - self.window)
        pipe.zcard(rk)
        pipe.zrange(rk, 0, 0, withscores=True)
        _, count, oldest = pipe.execute()
        return int(count), (oldest[0][1] if oldest else now)

    def _with_redis(self, fn):
        client = redis_client.get_redis()
        if client is None:
            return False
        try:
            fn(client)
            return True
        except TooManyRequestsError:
            raise
        except Exception as exc:  # noqa: BLE001 - any Redis failure → memory fallback
            redis_client.mark_down(exc)
            return False

    def check(self, *keys: str) -> None:
        """Raise 429 if any key is over its limit."""
        def via_redis(client):
            now = time.time()
            for key in keys:
                count, oldest = self._redis_count(client, key, now)
                if count >= self.max_events:
                    retry = max(1, math.ceil(oldest + self.window - now))
                    raise TooManyRequestsError("Too many attempts. Please wait before trying again.", retry_after=retry)

        if self._with_redis(via_redis):
            return
        now = time.monotonic()
        with self._lock:
            for key in keys:
                q = self._prune(key, now)
                if len(q) >= self.max_events:
                    retry = max(1, math.ceil(q[0] + self.window - now))
                    raise TooManyRequestsError(
                        "Too many attempts. Please wait before trying again.", retry_after=retry
                    )

    def hit(self, *keys: str) -> None:
        def via_redis(client):
            now = time.time()
            pipe = client.pipeline()
            for key in keys:
                rk = self._rkey(key)
                pipe.zadd(rk, {uuid.uuid4().hex: now})
                pipe.expire(rk, self.window + 5)
            pipe.execute()

        if self._with_redis(via_redis):
            return
        now = time.monotonic()
        with self._lock:
            for key in keys:
                self._prune(key, now).append(now)

    def reset(self, *keys: str) -> None:
        self._with_redis(lambda client: client.delete(*[self._rkey(k) for k in keys]))
        with self._lock:
            for key in keys:
                self._events.pop(key, None)

    def clear(self) -> None:
        def via_redis(client):
            for rk in client.scan_iter(f"replate:rl:{self.name}:*"):
                client.delete(rk)

        self._with_redis(via_redis)
        with self._lock:
            self._events.clear()
