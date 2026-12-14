from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..schemas.schemas import DashboardStats, ImpactStats
from ..services import stats
from ..services.expiry import expire_overdue_donations

router = APIRouter(prefix="/api", tags=["Statistics"])


@router.get("/statistics/dashboard", response_model=DashboardStats, summary="Operational dashboard counters")
@router.get("/stats/dashboard", response_model=DashboardStats, include_in_schema=False)
def get_dashboard_stats(db=Depends(get_db)):
    expire_overdue_donations(db)
    return stats.dashboard_stats(db)


@router.get("/statistics/impact", response_model=ImpactStats, summary="Verified impact (completed rescues only)")
@router.get("/stats/impact", response_model=ImpactStats, include_in_schema=False)
def get_impact_stats(db: Session = Depends(get_db)):
    expire_overdue_donations(db)
    return stats.impact_stats(db)
