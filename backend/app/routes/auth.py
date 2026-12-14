from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..exceptions import ERROR_RESPONSES, NotFoundError
from ..models.models import User
from ..schemas.schemas import DemoLoginRequest, LoginRequest, RegisterRequest, TokenResponse, UserOut
from ..security import create_access_token
from ..services import accounts

router = APIRouter(prefix="/api/auth", tags=["Authentication"], responses={k: ERROR_RESPONSES[k] for k in (401, 422)})


def _token_response(user: User) -> TokenResponse:
    token, expires_in = create_access_token(user.id, user.role.value)
    return TokenResponse(access_token=token, expires_in=expires_in, user=UserOut.model_validate(user))


@router.post("/register", response_model=TokenResponse, status_code=201, summary="Create a donor or NGO account",
             responses={409: ERROR_RESPONSES[409]})
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    """Self-service sign-up for donors and NGOs. NGO accounts create their NGO in
    **pending** verification; it cannot accept donations until an admin verifies it."""
    return _token_response(accounts.register_user(db, data))


@router.post("/login", response_model=TokenResponse, summary="Sign in with email and password (JSON)")
def login(data: LoginRequest, db: Session = Depends(get_db)):
    return _token_response(accounts.authenticate(db, data.email, data.password))


@router.post("/token", summary="OAuth2 password flow (used by the Swagger 'Authorize' button)")
def token(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = accounts.authenticate(db, form.username, form.password)
    access_token, expires_in = create_access_token(user.id, user.role.value)
    return {"access_token": access_token, "token_type": "bearer", "expires_in": expires_in}


@router.get("/me", response_model=UserOut, summary="Current user")
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/demo-login", response_model=TokenResponse, summary="Sign in as a seeded demo account (DEMO_MODE only)",
             responses={404: {"description": "Demo mode disabled or demo accounts not seeded"}})
def demo_login(data: DemoLoginRequest, db: Session = Depends(get_db)):
    """Powers the frontend's role switcher during demos. Disabled (404) when
    `DEMO_MODE=false`, which is the default with `ENV=production`."""
    if not settings.demo_mode:
        raise NotFoundError("Not found")
    return _token_response(accounts.demo_user(db, data.role))
