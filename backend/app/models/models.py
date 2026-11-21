import datetime
from sqlalchemy import Column, String, Integer, Float, DateTime, ForeignKey, Text, Boolean
from sqlalchemy.orm import relationship
from ..database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    role = Column(String, nullable=False) # 'donor', 'ngo', 'admin'
    organization = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    donations = relationship("Donation", back_populates="donor")


class Donation(Base):
    __tablename__ = "donations"

    id = Column(String, primary_key=True, index=True)
    donor_id = Column(String, ForeignKey("users.id"), nullable=True)
    donor_name = Column(String, nullable=False)
    donor_type = Column(String, default="Commercial Kitchen")
    food_name = Column(String, nullable=False)
    category = Column(String, nullable=False)
    quantity = Column(Float, nullable=False)
    unit = Column(String, nullable=False)
    description = Column(Text, default="")
    food_type = Column(String, default="Prepared")
    storage_information = Column(Text, default="")
    temperature_requirement = Column(String, default="ambient")
    pickup_location = Column(String, nullable=False)
    pickup_area = Column(String, default="Downtown")
    distance_miles = Column(Float, default=2.0)
    pickup_deadline = Column(DateTime, nullable=False)
    status = Column(String, default="available") # available, accepted, pickup_scheduled, collected, completed
    urgency = Column(String, default="medium")
    estimated_meals = Column(Integer, default=50)
    image_url = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    donor = relationship("User", back_populates="donations")
    requests = relationship("DonationRequest", back_populates="donation")
    rescue_record = relationship("RescueRecord", back_populates="donation", uselist=False)


class NGO(Base):
    __tablename__ = "ngos"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    contact_person = Column(String, default="Director")
    phone = Column(String, default="+1 (555) 000-0000")
    address = Column(String, nullable=False)
    latitude = Column(Float, default=37.7749)
    longitude = Column(Float, default=-122.4194)
    capacity = Column(String, nullable=False) # e.g. "800 meals/day"
    daily_quota_meals = Column(Integer, default=800)
    accepted_categories = Column(String, default="Cooked Meals,Bakery & Pastry,Fresh Produce") # comma separated
    availability = Column(String, default="active") # active, busy, off-duty
    active_drivers = Column(Integer, default=4)
    refrigerated_fleet = Column(Boolean, default=True)
    fleet_assigned = Column(String, default="Transit Van #01")
    rating = Column(Float, default=4.9)
    verification_status = Column(String, default="verified") # verified, pending

    requests = relationship("DonationRequest", back_populates="ngo")
    rescue_records = relationship("RescueRecord", back_populates="ngo")


class DonationRequest(Base):
    __tablename__ = "donation_requests"

    id = Column(String, primary_key=True, index=True)
    donation_id = Column(String, ForeignKey("donations.id"), nullable=False)
    ngo_id = Column(String, ForeignKey("ngos.id"), nullable=False)
    pickup_time = Column(DateTime, nullable=True)
    status = Column(String, default="accepted") # accepted, pickup_scheduled, collected, completed
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    donation = relationship("Donation", back_populates="requests")
    ngo = relationship("NGO", back_populates="requests")


class RescueRecord(Base):
    __tablename__ = "rescue_records"

    id = Column(String, primary_key=True, index=True)
    donation_id = Column(String, ForeignKey("donations.id"), unique=True, nullable=False)
    ngo_id = Column(String, ForeignKey("ngos.id"), nullable=False)
    quantity_rescued = Column(Float, nullable=False)
    meals_rescued = Column(Integer, default=50)
    carbon_saved_kg = Column(Float, default=80.0)
    completed_at = Column(DateTime, default=datetime.datetime.utcnow)

    donation = relationship("Donation", back_populates="rescue_record")
    ngo = relationship("NGO", back_populates="rescue_records")

