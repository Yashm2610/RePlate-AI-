"""Rule-based assistance endpoints (no language model; outputs say so)."""
import datetime as dt
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..ai.anomalies import find_anomalies
from ..ai.forecast import forecast_donations
from ..ai.parser import parse_donation_text
from ..database import get_db
from ..deps import require_roles
from ..exceptions import ERROR_RESPONSES
from ..models.enums import FoodCategory, UserRole
from ..models.models import User

router = APIRouter(prefix="/api/ai", tags=["Assistance (rule-based)"], responses={k: ERROR_RESPONSES[k] for k in (401, 403)})
admin_only = require_roles(UserRole.ADMIN)


class ParseRequest(BaseModel):
    text: str = Field(..., min_length=3, max_length=500)


@router.post("/parse-donation", summary="Suggest donation form fields from a sentence")
def parse_donation(body: ParseRequest, _: User = Depends(require_roles(UserRole.DONOR, UserRole.ADMIN))):
    return parse_donation_text(body.text)


@router.get("/forecast", summary="Donation supply forecast (seasonal baseline, back-tested)")
def forecast(
    days: int = Query(7, ge=1, le=28),
    category: Optional[FoodCategory] = None,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    return forecast_donations(db, days=days, category=category.value if category else None)


@router.get("/anomalies", summary="Listings a person should double-check")
def anomalies(days: int = Query(7, ge=1, le=90), db: Session = Depends(get_db), _: User = Depends(admin_only)):
    flags = find_anomalies(db, since=dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days))
    return {"source": "rules", "window_days": days, "flags": flags}
