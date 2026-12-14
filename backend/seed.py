"""Demo data for RePlate AI.

Usage (from the backend folder):
    python seed.py            # migrate + seed an empty database
    python seed.py --reset    # wipe all rows and re-seed (fresh deadlines for demos)

Seeded accounts have no password (they can only be used through
``POST /api/auth/demo-login`` in DEMO_MODE) unless SEED_DEMO_PASSWORD is set,
in which case every seeded account gets that password.
"""
import datetime
import logging
import os
import sys

# Add parent directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from sqlalchemy import delete, func, select

from app.database import Base, SessionLocal
from app.models.enums import DonationStatus
from app.models.models import User, Donation, NGO, DonationRequest, DonationStatusEvent, RescueRecord
from app.policy import to_kg
from app.security import hash_password

logger = logging.getLogger("replate.seed")

# Approximate San Francisco coordinates so distance-based matching is meaningful.
DONATION_COORDINATES = {
    "DON-8492": (37.7890, -122.4010),
    "DON-8495": (37.7946, -122.3999),
    "DON-8488": (37.7699, -122.4469),
    "DON-8481": (37.7520, -122.3880),
    "DON-8475": (37.7680, -122.3900),
    "DON-8469": (37.7400, -122.3800),
    "DON-8452": (37.7840, -122.4080),
    "DON-8440": (37.8080, -122.4170),
    "DON-8435": (37.7870, -122.4570),
    "DON-8422": (37.7300, -122.4500),
    "DON-8410": (37.7920, -122.4030),
}


def reset_database():
    """Delete all rows (children first). Schema is left intact."""
    with SessionLocal() as db:
        for table in reversed(Base.metadata.sorted_tables):
            db.execute(delete(table))
        db.commit()


def seed_database():
    db = SessionLocal()

    try:
        # Check if already seeded
        if db.execute(select(func.count()).select_from(User)).scalar_one() > 0:
            logger.info("Database already contains data, skipping seed.")
            return

        logger.info("Seeding RePlate AI database...")
        demo_password_hash = hash_password(os.environ["SEED_DEMO_PASSWORD"]) if os.getenv("SEED_DEMO_PASSWORD") else None

        # 1. Users (Donors, NGOs, Admin)
        users = [
            User(id="user-donor-01", name="Elena Vance", email="elena@latelier.com", role="donor", organization="L'Atelier Boulangerie & Cafe"),
            User(id="user-donor-02", name="Marcus Sterling", email="marcus@grandhyatt.com", role="donor", organization="The Grand Hyatt Pavilion"),
            User(id="user-donor-03", name="Sarah Jenkins", email="sjenkins@verdantgrocers.com", role="donor", organization="Verdant Harvest Grocers"),
            User(id="user-ngo-01", name="David Chen", email="dchen@citybread.org", role="ngo", organization="City Bread & Shelter Relief", ngo_id="NGO-102"),
            User(id="user-ngo-02", name="Elena Rostova", email="elena@southsidefood.org", role="ngo", organization="Southside Family Food Alliance", ngo_id="NGO-108"),
            User(id="user-admin-01", name="Platform Administrator", email="admin@replate.ai", role="admin", organization="RePlate Autonomous Dispatch Operations"),
        ]
        for u in users:
            u.password_hash = demo_password_hash
            u.email_verified_at = datetime.datetime.now(datetime.timezone.utc)  # curated demo accounts
        db.add_all(users)

        # 2. NGOs (6 or more verified NGOs)
        ngos = [
            NGO(
                id="NGO-102",
                name="City Bread & Shelter Relief",
                contact_person="David Chen, Logistics Lead",
                phone="+1 (555) 349-8812",
                address="540 8th Street, Downtown",
                latitude=37.7749,
                longitude=-122.4194,
                capacity="800 meals/day",
                daily_quota_meals=800,
                accepted_categories="Cooked Meals,Bakery & Pastry,Fresh Produce,Dairy & Refrigerated,Beverages",
                availability="active",
                active_drivers=6,
                refrigerated_fleet=True,
                fleet_assigned="Transit Van #04 (Refrigerated)",
                rating=4.95,
                verification_status="verified"
            ),
            NGO(
                id="NGO-105",
                name="Second Plate Community Kitchens",
                contact_person="Marcus Vance",
                phone="+1 (555) 438-2910",
                address="1200 Industrial Parkway, South",
                latitude=37.7650,
                longitude=-122.4080,
                capacity="1,500 meals/day",
                daily_quota_meals=1500,
                accepted_categories="Cooked Meals,Bakery & Pastry,Fresh Produce,Packaged & Canned",
                availability="active",
                active_drivers=12,
                refrigerated_fleet=True,
                fleet_assigned="Heavy Transport Truck B-12",
                rating=4.92,
                verification_status="verified"
            ),
            NGO(
                id="NGO-108",
                name="Southside Family Food Alliance",
                contact_person="Elena Rostova",
                phone="+1 (555) 672-9104",
                address="880 Oceanway Avenue, Harbor",
                latitude=37.7500,
                longitude=-122.3900,
                capacity="450 meals/day",
                daily_quota_meals=450,
                accepted_categories="Fresh Produce,Dairy & Refrigerated,Packaged & Canned,Beverages,Bakery & Pastry",
                availability="active",
                active_drivers=4,
                refrigerated_fleet=False,
                fleet_assigned="EcoCargo Electric Van #2",
                rating=4.85,
                verification_status="verified"
            ),
            NGO(
                id="NGO-112",
                name="Haven Elder Care Provisions",
                contact_person="Clara Oswald",
                phone="+1 (555) 890-1234",
                address="310 Oakwood Boulevard, West",
                latitude=37.7800,
                longitude=-122.4300,
                capacity="320 meals/day",
                daily_quota_meals=320,
                accepted_categories="Cooked Meals,Dairy & Refrigerated,Bakery & Pastry",
                availability="active",
                active_drivers=3,
                refrigerated_fleet=False,
                fleet_assigned="Care Express Van #01",
                rating=4.91,
                verification_status="verified"
            ),
            NGO(
                id="NGO-115",
                name="Youth Action Pantry & Dining",
                contact_person="Jordan Taylor",
                phone="+1 (555) 234-5678",
                address="740 University Way",
                latitude=37.7850,
                longitude=-122.4150,
                capacity="600 meals/day",
                daily_quota_meals=600,
                accepted_categories="Cooked Meals,Bakery & Pastry,Beverages,Packaged & Canned",
                availability="active",
                active_drivers=5,
                refrigerated_fleet=True,
                fleet_assigned="Youth Fleet Sprinter #03",
                rating=4.88,
                verification_status="verified"
            ),
            NGO(
                id="NGO-120",
                name="Metropolitan Zero-Hunger Coalition",
                contact_person="Dr. Angela Wright",
                phone="+1 (555) 998-7711",
                address="1500 Civic Center Plaza",
                latitude=37.7780,
                longitude=-122.4200,
                capacity="2,200 meals/day",
                daily_quota_meals=2200,
                accepted_categories="Cooked Meals,Bakery & Pastry,Fresh Produce,Dairy & Refrigerated,Packaged & Canned,Beverages",
                availability="active",
                active_drivers=14,
                refrigerated_fleet=True,
                fleet_assigned="Refrigerated Freight Unit #08",
                rating=4.98,
                verification_status="verified"
            ),
        ]
        db.add_all(ngos)

        # 3. Donations (11 with different categories, urgencies, and statuses)
        now = datetime.datetime.now(datetime.timezone.utc)
        donations = [
            Donation(
                id="DON-8492",
                donor_id="user-donor-01",
                donor_name="L'Atelier Boulangerie & Cafe",
                donor_type="Bakery",
                food_name="Artisan Sourdough & Viennoiserie Assortment",
                category="Bakery & Pastry",
                quantity=45.0,
                unit="boxes (~180 loaves/pastries)",
                description="Freshly baked this morning; leftover artisanal rustic batards, whole grain loaves, and chocolate brioches in bakery crates.",
                food_type="Baked goods",
                storage_information="Keep in dry room temperature in provided moisture-safe liner cartons.",
                temperature_requirement="ambient",
                pickup_location="450 North Michigan Ave, Suite 102",
                pickup_area="Downtown Core",
                distance_miles=1.4,
                pickup_deadline=now + datetime.timedelta(hours=2.5),
                status="available",
                urgency="high",
                estimated_meals=140,
                image_url="https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80"
            ),
            Donation(
                id="DON-8495",
                donor_id="user-donor-02",
                donor_name="The Grand Hyatt Pavilion Catering",
                donor_type="Hotel & Banquet",
                food_name="Prepared Mediterranean Buffet Trays & Grain Bowls",
                category="Cooked Meals",
                quantity=28.0,
                unit="hotel pans (approx 75kg)",
                description="High-end catered corporate luncheon excess. Lemon herb chicken, roasted za'atar vegetables, quinoa pilaf, and roasted chickpea hummus.",
                food_type="Hot prepared meal",
                storage_information="Hot-held at 64°C (147°F) until collection. Requires rapid transport with insulated thermal carriers.",
                temperature_requirement="hot-holding",
                pickup_location="700 Grand Plaza Way",
                pickup_area="Financial District",
                distance_miles=2.1,
                pickup_deadline=now + datetime.timedelta(hours=1.2),
                status="available",
                urgency="critical",
                estimated_meals=180,
                image_url="https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=600&q=80"
            ),
            Donation(
                id="DON-8488",
                donor_id="user-donor-03",
                donor_name="Verdant Harvest Grocers & Co.",
                donor_type="Supermarket",
                food_name="Hydroponic Greens, Heirloom Tomatoes & Organic Berries",
                category="Fresh Produce",
                quantity=120.0,
                unit="produce crates (~160kg)",
                description="Crisp romaine, Tuscan kale bunches, organic strawberries and vine cherry tomatoes. Surpluses from daily distribution cycle.",
                food_type="Raw produce",
                storage_information="Refrigerated loading dock at 4°C. Ready for refrigerated van or insulated pickup.",
                temperature_requirement="chilled",
                pickup_location="1240 Market Square Boulevard",
                pickup_area="Westside Market Quarter",
                distance_miles=3.8,
                pickup_deadline=now + datetime.timedelta(hours=6.0),
                status="accepted",
                urgency="medium",
                estimated_meals=310,
                image_url="https://images.unsplash.com/photo-1610348725531-843dff563e2c?auto=format&fit=crop&w=600&q=80"
            ),
            Donation(
                id="DON-8481",
                donor_id="user-donor-03",
                donor_name="Pacific Rim Natural Foods",
                donor_type="Supermarket",
                food_name="Greek Yogurts, Artisanal Oat Milk & Cheeses",
                category="Dairy & Refrigerated",
                quantity=60.0,
                unit="cartons",
                description="Individual unsweetened greek yogurts, barista-grade oat milk cartons, pasteurized cheddar blocks.",
                food_type="Dairy and plant milk",
                storage_information="Must remain chilled at 2-5°C in temperature verified cold case.",
                temperature_requirement="chilled",
                pickup_location="880 Oceanway Avenue",
                pickup_area="Harbor District",
                distance_miles=5.2,
                pickup_deadline=now + datetime.timedelta(hours=8.0),
                status="pickup_scheduled",
                urgency="low",
                estimated_meals=120,
                image_url="https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=600&q=80"
            ),
            Donation(
                id="DON-8475",
                donor_id="user-donor-02",
                donor_name="Apex Tech HQ Executive Dining",
                donor_type="Corporate Cafeteria",
                food_name="Hot Sandwiches, Wraps & Seasonal Grain Salads",
                category="Cooked Meals",
                quantity=85.0,
                unit="boxes",
                description="Pre-boxed gourmet turkey cranberry wraps, roasted veggie panini, and quinoa bowls with balsamic dressing.",
                food_type="Individually boxed meals",
                storage_information="Insulated hot/cold holding bags. Ready at loading bay B.",
                temperature_requirement="ambient",
                pickup_location="100 Innovation Way, Bldg 3 Dock",
                pickup_area="Silicon Tech Park",
                distance_miles=4.5,
                pickup_deadline=now + datetime.timedelta(hours=1.8),
                status="available",
                urgency="critical",
                estimated_meals=85,
                image_url="https://images.unsplash.com/photo-1509722747041-616f39b57569?auto=format&fit=crop&w=600&q=80"
            ),
            Donation(
                id="DON-8469",
                donor_id="user-donor-03",
                donor_name="Metro Food Distributors Logistics",
                donor_type="Supermarket",
                food_name="Canned Pulses, Whole Grains & Pantry Staples",
                category="Packaged & Canned",
                quantity=400.0,
                unit="units",
                description="Surplus dry chickpeas, organic black beans, crushed San Marzano tomatoes, and jasmine rice bags.",
                food_type="Shelf stable pantry",
                storage_information="Palletized, dry warehouse storage. Forklift loading available.",
                temperature_requirement="ambient",
                pickup_location="3200 Industrial Parkway",
                pickup_area="Logistics Hub South",
                distance_miles=7.9,
                pickup_deadline=now + datetime.timedelta(hours=24.0),
                status="collected",
                urgency="low",
                estimated_meals=800,
                image_url="https://images.unsplash.com/photo-1584473457406-624048518851?auto=format&fit=crop&w=600&q=80"
            ),
            Donation(
                id="DON-8452",
                donor_id="user-donor-01",
                donor_name="Green Vitality Organics",
                donor_type="Restaurant",
                food_name="Fresh Pressed Juice & Organic Smoothie Bottles",
                category="Beverages",
                quantity=150.0,
                unit="bottles",
                description="Cold-pressed apple ginger kale and berry pomegranate bottles bottled yesterday.",
                food_type="Juice bottles",
                storage_information="Kept chilled in cold storage display at 3°C.",
                temperature_requirement="chilled",
                pickup_location="220 Market Way",
                pickup_area="Midtown",
                distance_miles=2.8,
                pickup_deadline=now - datetime.timedelta(hours=2.0),
                status="completed",
                urgency="low",
                estimated_meals=150,
                image_url="https://images.unsplash.com/photo-1600271886742-f049cd451bba?auto=format&fit=crop&w=600&q=80"
            ),
            Donation(
                id="DON-8440",
                donor_id="user-donor-02",
                donor_name="Marriott Harbor Convention Dining",
                donor_type="Hotel & Banquet",
                food_name="Steamed Dumplings, Jasmine Rice & Teriyaki Bowls",
                category="Cooked Meals",
                quantity=70.0,
                unit="trays",
                description="Surplus Asian conference banquet dishes kept at 65°C in warmer units.",
                food_type="Prepared hot buffet",
                storage_information="Maintained above 63°C in warming cabinets.",
                temperature_requirement="hot-holding",
                pickup_location="550 Marina Promenade",
                pickup_area="Harbor Center",
                distance_miles=3.1,
                pickup_deadline=now + datetime.timedelta(hours=3.0),
                status="available",
                urgency="high",
                estimated_meals=210,
                image_url="https://images.unsplash.com/photo-1541696432-82c6da8ce7bf?auto=format&fit=crop&w=600&q=80"
            ),
            Donation(
                id="DON-8435",
                donor_id="user-donor-01",
                donor_name="Cornerstone Artisan Bagels",
                donor_type="Bakery",
                food_name="New York Style Sesame & Everything Bagels",
                category="Bakery & Pastry",
                quantity=120.0,
                unit="bagels (10 bags)",
                description="Boiled and baked today at dawn. Crisp, soft interior, unsliced.",
                food_type="Bread",
                storage_information="Dry room temperature holding in clean poly bakery bags.",
                temperature_requirement="ambient",
                pickup_location="105 University Ave",
                pickup_area="Campus District",
                distance_miles=1.9,
                pickup_deadline=now + datetime.timedelta(hours=5.0),
                status="available",
                urgency="medium",
                estimated_meals=120,
                image_url="https://images.unsplash.com/photo-1585478259715-876acc5be8eb?auto=format&fit=crop&w=600&q=80"
            ),
            Donation(
                id="DON-8422",
                donor_id="user-donor-03",
                donor_name="Golden State Citrus Wholesale",
                donor_type="Supermarket",
                food_name="Navel Oranges, Meyer Lemons & Crisp Apples",
                category="Fresh Produce",
                quantity=95.0,
                unit="crates (~120kg)",
                description="Fresh seasonal citrus and apples with minor cosmetic blemishes, exceptional taste.",
                food_type="Fresh fruit",
                storage_information="Ventilated dry produce crates at 12°C.",
                temperature_requirement="ambient",
                pickup_location="4100 Farm to City Highway",
                pickup_area="Agricultural Hub",
                distance_miles=6.2,
                pickup_deadline=now + datetime.timedelta(hours=18.0),
                status="available",
                urgency="low",
                estimated_meals=280,
                image_url="https://images.unsplash.com/photo-1547514701-42782101795e?auto=format&fit=crop&w=600&q=80"
            ),
            Donation(
                id="DON-8410",
                donor_id="user-donor-01",
                donor_name="Sweet Greens & Deli",
                donor_type="Restaurant",
                food_name="Pre-packed Caesar & Mediterranean Salads",
                category="Cooked Meals",
                quantity=40.0,
                unit="salad bowls",
                description="Pre-packaged crisp romaine salads with separate dressing pots.",
                food_type="Salads",
                storage_information="Chilled display cabinet at 4°C.",
                temperature_requirement="chilled",
                pickup_location="320 Pine Street",
                pickup_area="Financial District",
                distance_miles=1.6,
                pickup_deadline=now - datetime.timedelta(hours=5.0),
                status="completed",
                urgency="low",
                estimated_meals=40,
                image_url="https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80"
            )
        ]
        for d in donations:
            d.latitude, d.longitude = DONATION_COORDINATES[d.id]
            d.created_at = d.updated_at = now - datetime.timedelta(hours=1)
        db.add_all(donations)

        # 4. Donation Requests & Rescue Records
        reqs = [
            DonationRequest(
                id="REQ-001",
                donation_id="DON-8488",
                ngo_id="NGO-102",
                created_at=now - datetime.timedelta(minutes=45),
                updated_at=now - datetime.timedelta(minutes=45)
            ),
            DonationRequest(
                id="REQ-002",
                donation_id="DON-8481",
                ngo_id="NGO-108",
                pickup_time=now + datetime.timedelta(hours=2),
                created_at=now - datetime.timedelta(hours=2),
                updated_at=now - datetime.timedelta(hours=1)
            ),
            DonationRequest(
                id="REQ-003",
                donation_id="DON-8469",
                ngo_id="NGO-105",
                created_at=now - datetime.timedelta(hours=4),
                updated_at=now - datetime.timedelta(hours=2)
            ),
            DonationRequest(
                id="REQ-004",
                donation_id="DON-8452",
                ngo_id="NGO-102",
                created_at=now - datetime.timedelta(hours=8),
                updated_at=now - datetime.timedelta(hours=3)
            ),
            DonationRequest(
                id="REQ-005",
                donation_id="DON-8410",
                ngo_id="NGO-102",
                created_at=now - datetime.timedelta(hours=10),
                updated_at=now - datetime.timedelta(hours=4)
            )
        ]
        db.add_all(reqs)

        # Completed rescue records
        completed_records = [
            RescueRecord(
                id="REC-001",
                donation_id="DON-8452",
                ngo_id="NGO-102",
                quantity_rescued=150.0,
                food_rescued_kg=to_kg(150.0, "bottles"),
                meals_rescued=150,
                carbon_saved_kg=120.0,
                completed_at=now - datetime.timedelta(hours=3)
            ),
            RescueRecord(
                id="REC-002",
                donation_id="DON-8410",
                ngo_id="NGO-102",
                quantity_rescued=40.0,
                food_rescued_kg=to_kg(40.0, "salad bowls"),
                meals_rescued=40,
                carbon_saved_kg=48.0,
                completed_at=now - datetime.timedelta(hours=4)
            )
        ]
        db.add_all(completed_records)

        # Audit trail: record how each seeded donation reached its current status.
        path = [DonationStatus.AVAILABLE, DonationStatus.ACCEPTED, DonationStatus.PICKUP_SCHEDULED,
                DonationStatus.COLLECTED, DonationStatus.COMPLETED]
        for d in donations:
            target = DonationStatus(d.status)
            steps = path[: path.index(target) + 1]
            previous = None
            for step in steps:
                db.add(DonationStatusEvent(donation_id=d.id, from_status=previous, to_status=step,
                                           note="Seeded demo data", created_at=d.created_at))
                previous = step

        db.commit()
        logger.info("Database seeded with %d donations, %d NGOs and %d completed rescues.",
                    len(donations), len(ngos), len(completed_records))

    except Exception:
        db.rollback()
        logger.exception("Error seeding database")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    from app.migrate import upgrade_database

    upgrade_database()
    if "--reset" in sys.argv:
        reset_database()
    seed_database()
