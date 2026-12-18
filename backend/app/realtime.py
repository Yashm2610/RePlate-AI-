"""Real-time updates over WebSockets, fed by the transactional outbox.

Flow::

    request handler ──(same DB transaction)──▶ outbox_events
                                                   │  polled every OUTBOX_POLL_SECONDS
                                                   ▼
                                  OutboxDispatcher (one per API process)
                                                   │
                                                   ▼
                                  Hub ──▶ connected browsers (/api/ws)

* Each process keeps its own cursor (last outbox id seen) and only serves the
  sockets connected to it, so several API workers all deliver correctly
  without coordinating. Nothing is marked "consumed": later consumers
  (Celery, n8n) can read the same rows with their own cursors.
* WebSockets are a convenience: if they are down, the browser falls back to
  polling and the in-app inbox (``/api/notifications``) is still complete.

Protocol (JSON text frames):

  client → {"type": "auth", "token": "<access token>"}     first frame, within 10 s
  server → {"type": "ready", "user_id": "..."}
  server → {"type": "donation.changed", "donation_id", "status", "from_status", "change"}
  server → {"type": "notification", "notification": {...}}   only to its recipient
  client → {"type": "ping"}  /  server → {"type": "pong"}
  server closes with 4001 when the access token expires or is invalid
  (the client reconnects with a fresh token) and 4003 for a disallowed origin.
"""
from __future__ import annotations

import asyncio
import datetime as dt
import logging
from collections import defaultdict

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import func, select
from starlette.concurrency import run_in_threadpool

from .config import settings
from .database import SessionLocal, utcnow
from .deps import user_from_access_token
from .exceptions import AppError
from .models.models import OutboxEvent
from .security import decode_access_token
from .services.notifications import TOPIC_DONATION_CHANGED, TOPIC_NOTIFICATION, prune_outbox

logger = logging.getLogger("replate.realtime")

AUTH_TIMEOUT_SECONDS = 10
IDLE_TIMEOUT_SECONDS = 75  # clients ping every 25 s
CLOSE_AUTH = 4001
CLOSE_ORIGIN = 4003


class Hub:
    """Sockets connected to this process, grouped by user id."""

    def __init__(self) -> None:
        self._by_user: dict[str, set[WebSocket]] = defaultdict(set)

    @property
    def connection_count(self) -> int:
        return sum(len(s) for s in self._by_user.values())

    def add(self, user_id: str, ws: WebSocket) -> None:
        self._by_user[user_id].add(ws)

    def remove(self, user_id: str, ws: WebSocket) -> None:
        sockets = self._by_user.get(user_id)
        if sockets is not None:
            sockets.discard(ws)
            if not sockets:
                self._by_user.pop(user_id, None)

    async def _send(self, user_id: str, ws: WebSocket, message: dict) -> None:
        try:
            await ws.send_json(message)
        except Exception:  # broken socket: drop it, the client reconnects
            self.remove(user_id, ws)

    async def route(self, topic: str, payload: dict) -> None:
        if topic == TOPIC_NOTIFICATION:
            user_id = payload.get("user_id")
            message = {"type": "notification", "notification": {k: v for k, v in payload.items() if k != "user_id"}}
            for ws in list(self._by_user.get(user_id, ())):
                await self._send(user_id, ws, message)
        elif topic == TOPIC_DONATION_CHANGED:
            message = {"type": "donation.changed", **{k: v for k, v in payload.items() if k != "donor_id"}}
            for user_id, sockets in list(self._by_user.items()):
                for ws in list(sockets):
                    await self._send(user_id, ws, message)


hub = Hub()


def _max_outbox_id() -> int:
    with SessionLocal() as db:
        return db.execute(select(func.coalesce(func.max(OutboxEvent.id), 0))).scalar_one()


def _fetch_after(cursor: int, limit: int = 500) -> list[tuple[int, str, dict]]:
    with SessionLocal() as db:
        rows = db.execute(
            select(OutboxEvent.id, OutboxEvent.topic, OutboxEvent.payload)
            .where(OutboxEvent.id > cursor)
            .order_by(OutboxEvent.id)
            .limit(limit)
        ).all()
        return [(r.id, r.topic, r.payload) for r in rows]


def _prune() -> int:
    with SessionLocal() as db:
        return prune_outbox(db, utcnow() - dt.timedelta(hours=settings.outbox_retention_hours))


class OutboxDispatcher:
    """Reads new outbox rows and hands them to the hub."""

    PRUNE_EVERY_SECONDS = 600

    def __init__(self, hub: Hub, cursor: int | None = None) -> None:
        self.hub = hub
        self.cursor = cursor

    async def dispatch_once(self) -> int:
        if self.cursor is None:
            self.cursor = await run_in_threadpool(_max_outbox_id)
            return 0
        rows = await run_in_threadpool(_fetch_after, self.cursor)
        for row_id, topic, payload in rows:
            await self.hub.route(topic, payload)
            self.cursor = row_id
        return len(rows)

    async def run(self) -> None:
        loop = asyncio.get_running_loop()
        last_prune = 0.0
        while True:
            try:
                await self.dispatch_once()
                if loop.time() - last_prune > self.PRUNE_EVERY_SECONDS:
                    last_prune = loop.time()
                    pruned = await run_in_threadpool(_prune)
                    if pruned:
                        logger.info("Pruned %d outbox event(s)", pruned)
            except asyncio.CancelledError:
                raise
            except Exception:  # a DB hiccup must not kill the loop
                logger.exception("Outbox dispatch failed; retrying")
            await asyncio.sleep(settings.outbox_poll_seconds)


# --------------------------------------------------------------------------- endpoint

router = APIRouter(tags=["Realtime"])


def _authenticate(token: str) -> tuple[str, float]:
    with SessionLocal() as db:
        user = user_from_access_token(db, token)
        return user.id, float(decode_access_token(token)["exp"])


def _origin_allowed(ws: WebSocket) -> bool:
    origin = ws.headers.get("origin")
    return origin is None or origin.rstrip("/") in settings.cors_origins


@router.websocket("/ws")
async def websocket_endpoint(ws: WebSocket) -> None:
    if not _origin_allowed(ws):
        await ws.close(code=CLOSE_ORIGIN)
        return
    await ws.accept()
    try:
        first = await asyncio.wait_for(ws.receive_json(), timeout=AUTH_TIMEOUT_SECONDS)
        if not isinstance(first, dict) or first.get("type") != "auth":
            raise AppError("First message must be auth.", code="auth_required")
        user_id, exp = await run_in_threadpool(_authenticate, str(first.get("token") or ""))
    except (asyncio.TimeoutError, AppError, ValueError) as exc:
        code = getattr(exc, "code", "auth_timeout")
        try:
            await ws.send_json({"type": "error", "code": code})
            await ws.close(code=CLOSE_AUTH)
        except Exception:
            pass
        return
    except WebSocketDisconnect:
        return

    hub.add(user_id, ws)
    try:
        await ws.send_json({"type": "ready", "user_id": user_id})
        while True:
            remaining = exp - dt.datetime.now(dt.timezone.utc).timestamp()
            if remaining <= 0:
                await ws.send_json({"type": "error", "code": "token_expired"})
                await ws.close(code=CLOSE_AUTH)
                return
            try:
                msg = await asyncio.wait_for(ws.receive_json(), timeout=min(remaining, IDLE_TIMEOUT_SECONDS))
            except asyncio.TimeoutError:
                if exp - dt.datetime.now(dt.timezone.utc).timestamp() > 0:
                    await ws.close()  # idle: no pings, client is gone
                    return
                continue
            if isinstance(msg, dict) and msg.get("type") == "ping":
                await ws.send_json({"type": "pong"})
    except (WebSocketDisconnect, RuntimeError, ValueError):
        pass
    finally:
        hub.remove(user_id, ws)
