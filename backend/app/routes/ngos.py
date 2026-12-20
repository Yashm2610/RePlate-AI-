from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..exceptions import ERROR_RESPONSES, NotFoundError
from ..models.models import NGO, User
from ..schemas.schemas import NGOOut, NGOUpdate
from ..services import accounts

router = APIRouter(prefix="/api/ngos", tags=["NGOs"])


@router.get("", response_model=list[NGOOut], summary="List NGOs")
def get_ngos(db: Session = Depends(get_db)):
    return db.execute(select(NGO).order_by(NGO.id)).scalars().all()


@router.get("/{ngo_id}", response_model=NGOOut, summary="Get an NGO", responses={404: ERROR_RESPONSES[404]})
def get_ngo_details(ngo_id: str, db: Session = Depends(get_db)):
    ngo = db.get(NGO, ngo_id)
    if ngo is None:
        raise NotFoundError("NGO not found")
    return ngo


@router.patch("/{ngo_id}", response_model=NGOOut, summary="Update NGO operations profile (own NGO/admin)",
              responses={k: ERROR_RESPONSES[k] for k in (401, 403, 404, 422)})
def update_ngo(ngo_id: str, data: NGOUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Availability, fleet and capacity feed directly into NGO matching.
    Verification status can only be changed by an admin (see `/api/admin`)."""
    return accounts.update_ngo(db, ngo_id, data, user)
