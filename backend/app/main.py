import logging
import os
import sys
import time
import uuid
from contextlib import asynccontextmanager

# Ensure the backend folder is importable (for `seed` and `uvicorn app.main:app` from any cwd).
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from fastapi import Depends, FastAPI, Request  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import get_db  # noqa: E402
from app.exceptions import register_exception_handlers  # noqa: E402
from app.routes.routes import router as api_router  # noqa: E402

logging.basicConfig(
    level=settings.log_level,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logging.getLogger("alembic.runtime.plugins").setLevel(logging.WARNING)
logger = logging.getLogger("replate")

if os.getenv("SENTRY_DSN", "").strip():
    # Optional error tracking: enabled only when SENTRY_DSN is set. No request bodies or PII are sent.
    try:
        import sentry_sdk

        sentry_sdk.init(
            dsn=os.environ["SENTRY_DSN"].strip(),
            environment=settings.env,
            send_default_pii=False,
            traces_sample_rate=float(os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0")),
        )
        logger.info("Sentry error tracking enabled")
    except ImportError:
        logger.warning("SENTRY_DSN is set but sentry-sdk is not installed; error tracking disabled.")


@asynccontextmanager
async def lifespan(_: FastAPI):
    from app.migrate import upgrade_database

    if settings.jwt_secret_is_ephemeral:
        logger.warning("JWT_SECRET not set: using a random per-process secret (tokens reset on restart).")
    if settings.demo_mode:
        logger.warning("DEMO_MODE is ON: /api/auth/demo-login lets anyone act as any seeded role. Disable in production.")
    if settings.is_production and settings.mail_backend in {"console", "file"}:
        logger.warning("MAIL_BACKEND=%s in production: verification/reset emails are not delivered and their "
                       "links are written to logs/disk. Configure MAIL_BACKEND=smtp.", settings.mail_backend)
    if settings.auto_migrate:
        upgrade_database()
    if settings.seed_on_startup:
        from seed import seed_database

        seed_database()

    dispatcher_task = None
    if settings.realtime_enabled:
        import asyncio

        from app.realtime import OutboxDispatcher, hub

        dispatcher_task = asyncio.create_task(OutboxDispatcher(hub).run(), name="outbox-dispatcher")
    yield
    if dispatcher_task is not None:
        dispatcher_task.cancel()
        try:
            await dispatcher_task
        except BaseException:
            pass


API_DESCRIPTION = """
Food-rescue network API connecting food donors with NGOs.

**Authentication**: obtain a bearer token from `POST /api/auth/login` (or the
*Authorize* button, which uses `/api/auth/token`). Read endpoints are public;
anything that changes data requires a token and the right role:

| Role  | Can |
|-------|-----|
| donor | publish, edit and cancel **own** donations |
| ngo   | accept donations for **own** verified NGO, schedule, collect, complete them; update own NGO profile |
| admin | everything, incl. NGO verification and manual expiry |

**Errors** always look like `{"detail": "...", "code": "..."}`.

**Lifecycle**: `available (→ matched) → accepted → pickup_scheduled → picked_up → delivered`,
with `rejected` (failed pickup inspection), `cancelled` (donor/admin) and `expired` (automatic).

**Real-time**: connect to the `/api/ws` WebSocket and send `{\"type\": \"auth\", \"token\": ...}`;
the in-app inbox is at `/api/notifications`.

All timestamps are ISO-8601 in UTC (`Z` suffix).
"""

app = FastAPI(
    title="RePlate AI API",
    description=API_DESCRIPTION,
    version="2.0.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.enable_docs else None,
    redoc_url="/redoc" if settings.enable_docs else None,
    openapi_url="/openapi.json" if settings.enable_docs else None,
)

# Bearer tokens (not cookies) are used, so credentials are not needed and
# origins are an explicit allow-list (configure with CORS_ORIGINS).
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
    request.state.request_id = request_id
    started = time.perf_counter()
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    logger.info(
        "%s %s -> %s (%.0f ms) [%s]",
        request.method, request.url.path, response.status_code, (time.perf_counter() - started) * 1000, request_id,
    )
    return response


register_exception_handlers(app)
app.include_router(api_router)

if settings.storage_backend == "local":
    from fastapi.staticfiles import StaticFiles

    from app.storage import LOCAL_MEDIA_DIR

    LOCAL_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    app.mount("/media", StaticFiles(directory=LOCAL_MEDIA_DIR), name="media")


@app.get("/", tags=["Health"], include_in_schema=False)
def root():
    return {
        "service": "RePlate AI Backend",
        "version": app.version,
        "status": "operational",
        "docs_url": "/docs" if settings.enable_docs else None,
    }


@app.get("/health", tags=["Health"], summary="Liveness and database connectivity")
@app.get("/api/health", tags=["Health"], include_in_schema=False)
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        logger.exception("Health check: database unreachable")
        return JSONResponse(status_code=503, content={"status": "unhealthy", "database": "unreachable"})
    from app import redis_client

    redis_state = redis_client.ping()
    # Redis is optional: its absence never makes the API unhealthy.
    return {
        "status": "healthy",
        "database": "ok",
        "redis": "not_configured" if redis_state is None else ("ok" if redis_state else "unreachable"),
    }
