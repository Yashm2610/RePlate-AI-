"""Domain exceptions and the HTTP handlers that render them.

Services raise these instead of ``HTTPException`` so business logic stays
independent of the web layer. Every error response has the same shape::

    {"detail": "<human readable message>", "code": "<machine readable code>"}

``detail`` matches FastAPI's default key, so existing clients keep working.
"""
from __future__ import annotations

import logging
import uuid

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, OperationalError

logger = logging.getLogger("replate.errors")


class AppError(Exception):
    status_code = 400
    code = "bad_request"

    def __init__(self, detail: str, *, code: str | None = None):
        super().__init__(detail)
        self.detail = detail
        if code:
            self.code = code


class NotFoundError(AppError):
    status_code = 404
    code = "not_found"


class UnauthorizedError(AppError):
    status_code = 401
    code = "unauthorized"


class ForbiddenError(AppError):
    status_code = 403
    code = "forbidden"


class ConflictError(AppError):
    status_code = 409
    code = "conflict"


class InvalidTransitionError(ConflictError):
    code = "invalid_transition"


class DomainValidationError(AppError):
    status_code = 422
    code = "validation_error"


class ServiceUnavailableError(AppError):
    status_code = 503
    code = "service_unavailable"


class TooManyRequestsError(AppError):
    status_code = 429
    code = "too_many_requests"

    def __init__(self, detail: str, *, retry_after: int, code: str | None = None):
        super().__init__(detail, code=code)
        self.retry_after = retry_after


ERROR_RESPONSES = {
    401: {"description": "Missing or invalid bearer token"},
    403: {"description": "Authenticated but not allowed to perform this action"},
    404: {"description": "Resource not found"},
    409: {"description": "Conflicts with the current state (e.g. invalid lifecycle transition, already claimed)"},
    422: {"description": "Request validation failed"},
    429: {"description": "Rate limited; see the Retry-After header"},
}


def _error(status: int, detail: str, code: str, headers: dict | None = None) -> JSONResponse:
    return JSONResponse(status_code=status, content={"detail": detail, "code": code}, headers=headers)


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError):
        headers = {"WWW-Authenticate": "Bearer"} if exc.status_code == 401 else None
        if isinstance(exc, TooManyRequestsError):
            headers = {"Retry-After": str(exc.retry_after)}
        return _error(exc.status_code, exc.detail, exc.code, headers)

    @app.exception_handler(IntegrityError)
    async def _integrity_error(request: Request, exc: IntegrityError):
        # Constraint violations that slipped past validation (or lost a race).
        logger.warning("Integrity error on %s %s: %s", request.method, request.url.path, exc.orig)
        return _error(409, "The request conflicts with existing data.", "integrity_conflict")

    @app.exception_handler(OperationalError)
    async def _operational_error(request: Request, exc: OperationalError):
        logger.error("Database unavailable on %s %s: %s", request.method, request.url.path, exc.orig)
        return _error(503, "Database temporarily unavailable. Please retry.", "database_unavailable")

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception):
        request_id = getattr(request.state, "request_id", None) or uuid.uuid4().hex
        logger.exception("Unhandled error [%s] on %s %s", request_id, request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error.", "code": "internal_error", "request_id": request_id},
        )
