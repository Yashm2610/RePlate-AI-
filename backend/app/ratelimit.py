"""Small sliding-window rate limiter for authentication endpoints.

State is held in process memory, which is correct for a single API process.
With several workers/replicas each keeps its own window, so the effective limit
is multiplied by the process count; Phase 6 moves this to Redis. Only failed
attempts are counted, so legitimate users are not locked out by successful use.
"""
from __future__ import annotations

import math
import threading
import time
from collections import defaultdict, deque

from .exceptions import TooManyRequestsError


class SlidingWindowLimiter:
    def __init__(self, max_events: int, window_seconds: int):
        self.max_events = max_events
        self.window = window_seconds
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float]:
        q = self._events[key]
        while q and q[0] <= now - self.window:
            q.popleft()
        return q

    def check(self, *keys: str) -> None:
        """Raise 429 if any key is over its limit."""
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
        now = time.monotonic()
        with self._lock:
            for key in keys:
                self._prune(key, now).append(now)

    def reset(self, *keys: str) -> None:
        with self._lock:
            for key in keys:
                self._events.pop(key, None)

    def clear(self) -> None:
        with self._lock:
            self._events.clear()
