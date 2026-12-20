"""Shared test fixtures.

Environment variables are set *before* the app is imported so every test runs
against an isolated in-memory SQLite database with a fixed JWT secret.
"""
import datetime as dt
import os
import sys

os.environ.update(
    {
        "ENV": "test",
        # TEST_DATABASE_URL lets CI run the same suite against PostgreSQL.
        "DATABASE_URL": os.environ.get("TEST_DATABASE_URL", "sqlite://"),
        "JWT_SECRET": "test-secret-that-is-long-enough-for-hs256-signing",
        "DEMO_MODE": "true",
        "SEED_ON_STARTUP": "false",
        "AUTO_MIGRATE": "false",
        "LOG_LEVEL": "WARNING",
        "MAIL_BACKEND": "memory",
        "ACCESS_TOKEN_MINUTES": "15",
    }
)
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models.enums import UserRole, VerificationStatus  # noqa: E402
from app.models.models import NGO, User  # noqa: E402
from app.security import create_access_token, hash_password  # noqa: E402

UTC = dt.timezone.utc


def iso_in(hours: float) -> str:
    return (dt.datetime.now(UTC) + dt.timedelta(hours=hours)).isoformat()


@pytest.fixture(autouse=True)
def fresh_db():
    from app import mailer
    from app.routes import auth as auth_routes

    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    mailer.SENT_MESSAGES.clear()
    auth_routes.login_limiter.clear()
    auth_routes.ip_login_limiter.clear()
    auth_routes.mail_limiter.clear()
    yield


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def client():
    # Not used as a context manager: skips lifespan (no migrations / seeding in tests).
    return TestClient(app)


class Factory:
    """Creates users/NGOs directly in the database and returns auth headers."""

    def __init__(self):
        self._n = 0

    def _next(self) -> int:
        self._n += 1
        return self._n

    def ngo(self, *, verified=True, categories=None, lat=37.7749, lng=-122.4194, quota=800, **overrides) -> NGO:
        n = self._next()
        with SessionLocal() as s:
            ngo = NGO(
                id=f"NGO-T{n}",
                name=f"Test NGO {n}",
                contact_person="Coordinator",
                phone="+1 555 0100",
                address=f"{n} Test Street",
                latitude=lat,
                longitude=lng,
                capacity=f"{quota} meals/day",
                daily_quota_meals=quota,
                active_drivers=overrides.pop("active_drivers", 4),
                refrigerated_fleet=overrides.pop("refrigerated_fleet", True),
                verification_status=VerificationStatus.VERIFIED if verified else VerificationStatus.PENDING,
                rating=4.5,
                **overrides,
            )
            ngo.accepted_categories = categories or [
                "Cooked Meals", "Bakery & Pastry", "Fresh Produce", "Dairy & Refrigerated", "Packaged & Canned", "Beverages"
            ]
            s.add(ngo)
            s.commit()
            return ngo

    def user(self, role: UserRole, *, ngo: NGO | None = None, password: str | None = None, org: str | None = None) -> User:
        n = self._next()
        if role == UserRole.NGO and ngo is None:
            ngo = self.ngo()
        with SessionLocal() as s:
            user = User(
                id=f"USR-T{n}",
                name=f"User {n}",
                email=f"user{n}@example.org",
                role=role,
                organization=org or (ngo.name if ngo else f"Org {n}"),
                ngo_id=ngo.id if ngo else None,
                password_hash=hash_password(password) if password else None,
            )
            s.add(user)
            s.commit()
            return user

    @staticmethod
    def headers(user: User) -> dict:
        token, _ = create_access_token(user.id, user.role.value)
        return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def factory():
    return Factory()


@pytest.fixture
def donor(factory):
    return factory.user(UserRole.DONOR, org="Test Bistro")


@pytest.fixture
def admin(factory):
    return factory.user(UserRole.ADMIN)


@pytest.fixture
def ngo_user(factory):
    return factory.user(UserRole.NGO)


def donation_payload(**overrides) -> dict:
    payload = {
        "food_name": "Vegetable Biryani Trays",
        "category": "Cooked Meals",
        "quantity": 40,
        "unit": "trays",
        "description": "Banquet surplus",
        "storage_information": "Hot-held at 65°C in insulated carriers",
        "temperature_requirement": "hot-holding",
        "pickup_location": "12 Market Street",
        "pickup_area": "Downtown",
        "latitude": 37.7790,
        "longitude": -122.4190,
        "pickup_deadline": iso_in(3),
    }
    payload.update(overrides)
    return payload


@pytest.fixture
def create_donation(client, factory, donor):
    def _create(user=None, **overrides) -> dict:
        r = client.post("/api/donations", json=donation_payload(**overrides), headers=factory.headers(user or donor))
        assert r.status_code == 201, r.text
        return r.json()

    return _create
