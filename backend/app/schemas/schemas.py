from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator
import datetime as dt

# User schemas
class UserBase(BaseModel):
    name: str
    email: str
    role: str
    organization: str

class UserCreate(UserBase):
    id: Optional[str] = None

class UserOut(UserBase):
    id: str
    created_at: datetime
    class Config:
        from_attributes = True

# NGO schemas
class NGOBase(BaseModel):
    name: str
    contact_person: Optional[str] = None
    phone: Optional[str] = None
    address: str
    latitude: Optional[float] = 37.7749
    longitude: Optional[float] = -122.4194
    capacity: str
    daily_quota_meals: Optional[int] = 800
    accepted_categories: str
    availability: Optional[str] = "active"
    active_drivers: Optional[int] = 4
    refrigerated_fleet: Optional[bool] = True
    fleet_assigned: Optional[str] = "Van #01"
    rating: Optional[float] = 4.9
    verification_status: Optional[str] = "verified"

class NGOCreate(NGOBase):
    id: Optional[str] = None

class NGOOut(NGOBase):
    id: str
    class Config:
        from_attributes = True

# Donation schemas
class DonationBase(BaseModel):
    food_name: str = Field(..., min_length=2, description="Food name or item title")
    category: str = Field(..., min_length=2, description="Food category")
    quantity: float = Field(..., gt=0, description="Quantity must be strictly positive")
    unit: str = Field(..., min_length=1, description="Unit of measurement")
    description: Optional[str] = ""
    food_type: Optional[str] = "Prepared"
    storage_information: Optional[str] = ""
    temperature_requirement: Optional[str] = "ambient"
    pickup_location: str = Field(..., min_length=2, description="Pickup address or location")
    pickup_area: Optional[str] = "Downtown"
    distance_miles: Optional[float] = 2.0
    pickup_deadline: datetime
    urgency: Optional[str] = "medium"

    @field_validator("pickup_deadline")
    @classmethod
    def validate_deadline_in_future(cls, v: datetime) -> datetime:
        # Check against current time (giving 60 seconds grace period for clock skew)
        now = datetime.now(dt.timezone.utc)
        v_utc = v if v.tzinfo is not None else v.replace(tzinfo=dt.timezone.utc)
        if (v_utc - now).total_seconds() < -60:
            raise ValueError("Pickup deadline must be in the future.")
        return v

class DonationCreate(DonationBase):
    donor_id: Optional[str] = None
    donor_name: Optional[str] = "L'Atelier Culinary & Banquet Group"
    donor_type: Optional[str] = "Commercial Kitchen"
    image_url: Optional[str] = None

class DonationUpdate(BaseModel):
    food_name: Optional[str] = None
    category: Optional[str] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    description: Optional[str] = None
    storage_information: Optional[str] = None
    pickup_location: Optional[str] = None
    pickup_deadline: Optional[datetime] = None
    status: Optional[str] = None
    urgency: Optional[str] = None

class DonationOut(DonationBase):
    id: str
    donor_id: Optional[str] = None
    donor_name: str
    donor_type: str
    status: str
    estimated_meals: int
    image_url: Optional[str] = None
    created_at: datetime
    claimed_by_ngo: Optional[dict] = None
    class Config:
        from_attributes = True

# Rescue schemas
class AcceptDonationRequest(BaseModel):
    ngo_id: str

class SchedulePickupRequest(BaseModel):
    pickup_time: datetime
    fleet_assigned: Optional[str] = None

class UpdateStatusRequest(BaseModel):
    status: str # accepted, pickup_scheduled, collected, completed

# Statistics schemas
class DashboardStats(BaseModel):
    active_donations: int
    pending_pickups: int
    completed_rescues: int
    total_meals_capacity: int
    total_carbon_offset_kg: float

class ImpactStats(BaseModel):
    meals_rescued: int
    food_rescued_kg: float
    carbon_offset_kg: float
    active_donors: int
    active_ngos: int
    rescue_success_rate: float

