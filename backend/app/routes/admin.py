from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_roles
from ..exceptions import ERROR_RESPONSES
from ..models.enums import UserRole
from ..models.models import User
from ..schemas.schemas import ExpirySweepResult, NGOOut, NGOVerificationUpdate
from ..services import accounts
from ..services.expiry import expire_overdue_donations

router = APIRouter(
    prefix="/api/admin",
    tags=["Administration"],
    responses={k: ERROR_RESPONSES[k] for k in (401, 403)},
)

admin_only = require_roles(UserRole.ADMIN)


@router.patch("/ngos/{ngo_id}/verification", response_model=NGOOut, summary="Verify, reject or re-pend an NGO",
              responses={404: ERROR_RESPONSES[404]})
def set_verification(ngo_id: str, data: NGOVerificationUpdate, db: Session = Depends(get_db),
                     _: User = Depends(admin_only)):
    return accounts.set_ngo_verification(db, ngo_id, data.verification_status)


@router.post("/expiry/run", response_model=ExpirySweepResult, summary="Expire overdue donations now")
def run_expiry(db: Session = Depends(get_db), user: User = Depends(admin_only)):
    ids = expire_overdue_donations(db, actor=user)
    return {"expired_count": len(ids), "donation_ids": ids}


@router.get("/webhooks/deliveries", summary="Recent outbound webhook deliveries (n8n)")
def list_webhook_deliveries(
    status: Optional[Literal["pending", "sent", "failed"]] = None,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    from ..models.models import WebhookDelivery

    stmt = select(WebhookDelivery).order_by(WebhookDelivery.id.desc()).limit(limit)
    if status:
        stmt = stmt.where(WebhookDelivery.status == status)
    return [
        {
            "id": d.id, "event_id": d.event_id, "topic": d.topic, "url": d.url, "status": d.status,
            "attempts": d.attempts, "last_status_code": d.last_status_code, "last_error": d.last_error,
            "next_attempt_at": d.next_attempt_at, "created_at": d.created_at, "sent_at": d.sent_at,
        }
        for d in db.execute(stmt).scalars()
    ]


@router.get("/analytics", summary="Platform analytics for a time window (admin)")
def analytics(days: int = Query(30, ge=7, le=365), db: Session = Depends(get_db), _: User = Depends(admin_only)):
    from ..services.analytics import admin_analytics

    return admin_analytics(db, days=days)
