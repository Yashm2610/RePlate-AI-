import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional

from ..database import get_db
from ..models.models import Donation, NGO, DonationRequest, RescueRecord, User
from ..schemas.schemas import (
    DonationCreate, DonationUpdate, DonationOut,
    NGOOut, AcceptDonationRequest, SchedulePickupRequest, UpdateStatusRequest,
    DashboardStats, ImpactStats
)
from ..ai.engine import analyze_food_urgency, match_ngos_for_donation

router = APIRouter(prefix="/api", tags=["RePlate Core API"])

def _format_donation_out(donation: Donation, db: Session) -> dict:
    d_dict = {
        "id": donation.id,
        "donor_id": donation.donor_id,
        "donor_name": donation.donor_name,
        "donor_type": donation.donor_type,
        "food_name": donation.food_name,
        "category": donation.category,
        "quantity": donation.quantity,
        "unit": donation.unit,
        "description": donation.description,
        "food_type": donation.food_type,
        "storage_information": donation.storage_information,
        "temperature_requirement": donation.temperature_requirement,
        "pickup_location": donation.pickup_location,
        "pickup_area": donation.pickup_area,
        "distance_miles": donation.distance_miles,
        "pickup_deadline": donation.pickup_deadline,
        "status": donation.status,
        "urgency": donation.urgency,
        "estimated_meals": donation.estimated_meals,
        "image_url": donation.image_url,
        "created_at": donation.created_at,
        "claimed_by_ngo": None
    }
    # Check if there is an active accepted request
    req = db.query(DonationRequest).filter(DonationRequest.donation_id == donation.id).first()
    if req and req.ngo:
        d_dict["claimed_by_ngo"] = {
            "id": req.ngo.id,
            "name": req.ngo.name,
            "contactPerson": req.ngo.contact_person,
            "phone": req.ngo.phone,
            "avatar": "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&h=120&q=80",
            "fleetAssigned": req.ngo.fleet_assigned
        }
    return d_dict

# 1. Create donation
@router.post("/donations", response_model=dict, status_code=201)
def create_donation(data: DonationCreate, db: Session = Depends(get_db)):
    # Calculate estimated meals
    meals = int(data.quantity * (3 if data.category == "Fresh Produce" else 1.5))
    
    # Calculate initial urgency analysis
    urgency_res = analyze_food_urgency(
        category=data.category,
        pickup_deadline=data.pickup_deadline,
        quantity=data.quantity,
        storage_information=data.storage_information or "",
        temperature_requirement=data.temperature_requirement or "ambient"
    )

    donation_id = f"DON-{uuid.uuid4().hex[:4].upper()}"
    new_donation = Donation(
        id=donation_id,
        donor_id=data.donor_id or "user-donor-01",
        donor_name=data.donor_name or "L'Atelier Culinary & Banquet Group",
        donor_type=data.donor_type or "Commercial Kitchen",
        food_name=data.food_name,
        category=data.category,
        quantity=data.quantity,
        unit=data.unit,
        description=data.description or "",
        food_type=data.food_type or "Prepared",
        storage_information=data.storage_information or "",
        temperature_requirement=data.temperature_requirement or "ambient",
        pickup_location=data.pickup_location,
        pickup_area=data.pickup_area or "Downtown",
        distance_miles=data.distance_miles or 1.8,
        pickup_deadline=data.pickup_deadline,
        status="available",
        urgency=urgency_res["urgency_level"],
        estimated_meals=meals,
        image_url=data.image_url or (
            "https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=600&q=80"
            if data.category == "Cooked Meals" else
            "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80"
        )
    )
    db.add(new_donation)
    db.commit()
    db.refresh(new_donation)
    return _format_donation_out(new_donation, db)

# 2. Get all donations
@router.get("/donations", response_model=List[dict])
def get_all_donations(
    category: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    urgency: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(Donation)
    if category and category.lower() != "all":
        query = query.filter(Donation.category == category)
    if status and status.lower() != "all":
        query = query.filter(Donation.status == status)
    if urgency and urgency.lower() != "all":
        query = query.filter(Donation.urgency == urgency)
    if search:
        s = f"%{search}%"
        query = query.filter((Donation.food_name.ilike(s)) | (Donation.donor_name.ilike(s)) | (Donation.id.ilike(s)))

    donations = query.order_by(Donation.pickup_deadline.asc()).all()
    return [_format_donation_out(d, db) for d in donations]

# 3. Get donation by ID
@router.get("/donations/{donation_id}", response_model=dict)
def get_donation_by_id(donation_id: str, db: Session = Depends(get_db)):
    donation = db.query(Donation).filter(Donation.id == donation_id).first()
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")
    return _format_donation_out(donation, db)

# 4. Update donation
@router.patch("/donations/{donation_id}", response_model=dict)
def update_donation(donation_id: str, data: DonationUpdate, db: Session = Depends(get_db)):
    donation = db.query(Donation).filter(Donation.id == donation_id).first()
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")

    update_dict = data.dict(exclude_unset=True)
    for field, val in update_dict.items():
        setattr(donation, field, val)

    db.commit()
    db.refresh(donation)
    return _format_donation_out(donation, db)

# 5. Cancel donation
@router.delete("/donations/{donation_id}", response_model=dict)
def cancel_donation(donation_id: str, db: Session = Depends(get_db)):
    donation = db.query(Donation).filter(Donation.id == donation_id).first()
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")

    donation.status = "cancelled"
    db.commit()
    return {"message": f"Donation {donation_id} cancelled successfully."}

# 6. Get NGOs
@router.get("/ngos", response_model=List[dict])
def get_ngos(db: Session = Depends(get_db)):
    ngos = db.query(NGO).all()
    return [
        {
            "id": n.id,
            "name": n.name,
            "contact_person": n.contact_person,
            "phone": n.phone,
            "address": n.address,
            "latitude": n.latitude,
            "longitude": n.longitude,
            "capacity": n.capacity,
            "daily_quota_meals": n.daily_quota_meals,
            "accepted_categories": [c.strip() for c in n.accepted_categories.split(",")],
            "availability": n.availability,
            "active_drivers": n.active_drivers,
            "refrigerated_fleet": n.refrigerated_fleet,
            "fleet_assigned": n.fleet_assigned,
            "rating": n.rating,
            "verification_status": n.verification_status
        }
        for n in ngos
    ]

# 7. Get NGO details
@router.get("/ngos/{ngo_id}", response_model=dict)
def get_ngo_details(ngo_id: str, db: Session = Depends(get_db)):
    n = db.query(NGO).filter(NGO.id == ngo_id).first()
    if not n:
        raise HTTPException(status_code=404, detail="NGO not found")
    return {
        "id": n.id,
        "name": n.name,
        "contact_person": n.contact_person,
        "phone": n.phone,
        "address": n.address,
        "capacity": n.capacity,
        "daily_quota_meals": n.daily_quota_meals,
        "accepted_categories": [c.strip() for c in n.accepted_categories.split(",")],
        "active_drivers": n.active_drivers,
        "refrigerated_fleet": n.refrigerated_fleet,
        "rating": n.rating,
        "verification_status": n.verification_status
    }

# Valid state transitions
VALID_TRANSITIONS = {
    "available": ["accepted", "cancelled"],
    "accepted": ["pickup_scheduled", "collected", "cancelled"],
    "pickup_scheduled": ["collected", "cancelled"],
    "collected": ["completed"],
    "completed": [],
    "cancelled": []
}

# 8. Accept donation
@router.post("/donations/{donation_id}/accept", response_model=dict)
def accept_donation(donation_id: str, req: AcceptDonationRequest, db: Session = Depends(get_db)):
    donation = db.query(Donation).filter(Donation.id == donation_id).first()
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")
    
    # Check if already accepted / claimed
    if donation.status != "available":
        raise HTTPException(
            status_code=400,
            detail=f"Donation cannot be accepted because current status is '{donation.status}'."
        )

    ngo = db.query(NGO).filter(NGO.id == req.ngo_id).first()
    if not ngo:
        raise HTTPException(status_code=404, detail=f"NGO '{req.ngo_id}' not found.")

    donation.status = "accepted"

    # Create or update DonationRequest
    req_record = db.query(DonationRequest).filter(DonationRequest.donation_id == donation_id).first()
    if not req_record:
        req_record = DonationRequest(
            id=f"REQ-{uuid.uuid4().hex[:6].upper()}",
            donation_id=donation_id,
            ngo_id=req.ngo_id,
            status="accepted"
        )
        db.add(req_record)
    else:
        req_record.ngo_id = req.ngo_id
        req_record.status = "accepted"

    db.commit()
    db.refresh(donation)
    return _format_donation_out(donation, db)

# 9. Schedule pickup (alias /donations/{id}/schedule as well)
@router.post("/donations/{donation_id}/schedule-pickup", response_model=dict)
@router.post("/donations/{donation_id}/schedule", response_model=dict)
def schedule_pickup(donation_id: str, req: SchedulePickupRequest, db: Session = Depends(get_db)):
    donation = db.query(Donation).filter(Donation.id == donation_id).first()
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")

    if donation.status not in ["available", "accepted"]:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot schedule pickup for donation in '{donation.status}' state."
        )

    donation.status = "pickup_scheduled"

    req_record = db.query(DonationRequest).filter(DonationRequest.donation_id == donation_id).first()
    if req_record:
        req_record.pickup_time = req.pickup_time
        req_record.status = "pickup_scheduled"
        if req.fleet_assigned:
            req_record.fleet_assigned = req.fleet_assigned
    else:
        req_record = DonationRequest(
            id=f"REQ-{uuid.uuid4().hex[:6].upper()}",
            donation_id=donation_id,
            ngo_id="NGO-102",
            pickup_time=req.pickup_time,
            status="pickup_scheduled"
        )
        db.add(req_record)

    db.commit()
    db.refresh(donation)
    return _format_donation_out(donation, db)

# 10. Update pickup status (workflow progression)
@router.patch("/donations/{donation_id}/status", response_model=dict)
@router.put("/donations/{donation_id}/status", response_model=dict)
def update_pickup_status(donation_id: str, req: UpdateStatusRequest, db: Session = Depends(get_db)):
    donation = db.query(Donation).filter(Donation.id == donation_id).first()
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")

    allowed = VALID_TRANSITIONS.get(donation.status, [])
    target = req.status.lower()
    if target not in allowed and target != donation.status:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status transition from '{donation.status}' to '{req.status}'. Allowed: {allowed}"
        )

    donation.status = target

    req_record = db.query(DonationRequest).filter(DonationRequest.donation_id == donation_id).first()
    if req_record:
        req_record.status = target

    # If completed, register in RescueRecord
    if target == "completed":
        rec = db.query(RescueRecord).filter(RescueRecord.donation_id == donation_id).first()
        if not rec:
            ngo_id = req_record.ngo_id if req_record else "NGO-102"
            new_rec = RescueRecord(
                id=f"REC-{uuid.uuid4().hex[:6].upper()}",
                donation_id=donation_id,
                ngo_id=ngo_id,
                quantity_rescued=donation.quantity,
                meals_rescued=donation.estimated_meals,
                carbon_saved_kg=round(donation.quantity * 1.8, 1),
                completed_at=datetime.utcnow()
            )
            db.add(new_rec)

    db.commit()
    db.refresh(donation)
    return _format_donation_out(donation, db)

# 11. Complete rescue
@router.post("/donations/{donation_id}/complete", response_model=dict)
def complete_rescue(donation_id: str, db: Session = Depends(get_db)):
    return update_pickup_status(donation_id, UpdateStatusRequest(status="completed"), db)

# 12. Dashboard statistics
@router.get("/statistics/dashboard", response_model=DashboardStats)
@router.get("/stats/dashboard", response_model=DashboardStats)
def get_dashboard_stats(db: Session = Depends(get_db)):
    donations = db.query(Donation).all()
    active_count = sum(1 for d in donations if d.status in ["available", "accepted", "pickup_scheduled"])
    pending_pickups = sum(1 for d in donations if d.status in ["accepted", "pickup_scheduled"])
    completed_rescues = sum(1 for d in donations if d.status in ["collected", "completed"])
    total_meals = sum(d.estimated_meals for d in donations)
    total_carbon = round(sum(d.quantity * 1.8 for d in donations), 1)

    return DashboardStats(
        active_donations=active_count,
        pending_pickups=pending_pickups,
        completed_rescues=completed_rescues,
        total_meals_capacity=total_meals,
        total_carbon_offset_kg=total_carbon
    )

# 13. Impact statistics
@router.get("/statistics/impact", response_model=ImpactStats)
@router.get("/stats/impact", response_model=ImpactStats)
def get_impact_stats(db: Session = Depends(get_db)):
    donations = db.query(Donation).all()
    rescued = [d for d in donations if d.status in ["accepted", "pickup_scheduled", "collected", "completed"]]

    meals = sum(d.estimated_meals for d in rescued) + 148200
    food_kg = round(sum(d.quantity * (1.0 if "kg" in d.unit.lower() else 1.25) for d in rescued) + 63700, 1)
    carbon_kg = round(sum(d.quantity * 1.8 for d in donations) + 191200, 1)

    unique_donors = len(set(d.donor_name for d in donations)) + 138
    unique_ngos = db.query(NGO).count() + 62
    success_rate = round((len(rescued) / max(1, len(donations))) * 100, 1)

    return ImpactStats(
        meals_rescued=meals,
        food_rescued_kg=food_kg,
        carbon_offset_kg=carbon_kg,
        active_donors=unique_donors,
        active_ngos=unique_ngos,
        rescue_success_rate=success_rate
    )

# 14. Get AI donation analysis
@router.get("/donations/{donation_id}/ai-analysis", response_model=dict)
def get_ai_analysis(donation_id: str, db: Session = Depends(get_db)):
    donation = db.query(Donation).filter(Donation.id == donation_id).first()
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")

    return analyze_food_urgency(
        category=donation.category,
        pickup_deadline=donation.pickup_deadline,
        quantity=donation.quantity,
        storage_information=donation.storage_information or "",
        temperature_requirement=donation.temperature_requirement or "ambient"
    )

# 15. Get NGO matching recommendations
@router.get("/donations/{donation_id}/match-ngos", response_model=List[dict])
@router.get("/donations/{donation_id}/ngo-matches", response_model=List[dict])
def get_matching_recommendations(donation_id: str, db: Session = Depends(get_db)):
    donation = db.query(Donation).filter(Donation.id == donation_id).first()
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found")

    ngos = db.query(NGO).all()
    ngo_dicts = [
        {
            "id": n.id,
            "name": n.name,
            "capacity": n.capacity,
            "daily_quota_meals": n.daily_quota_meals,
            "accepted_categories": n.accepted_categories,
            "refrigerated_fleet": n.refrigerated_fleet,
            "active_drivers": n.active_drivers,
            "distance_miles": donation.distance_miles or 2.0
        }
        for n in ngos
    ]

    don_dict = {
        "category": donation.category,
        "quantity": donation.quantity,
        "estimated_meals": donation.estimated_meals,
        "temperature_requirement": donation.temperature_requirement,
        "distance_miles": donation.distance_miles
    }

    return match_ngos_for_donation(don_dict, ngo_dicts)

