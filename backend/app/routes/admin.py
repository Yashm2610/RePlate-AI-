from fastapi import APIRouter, Depends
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
