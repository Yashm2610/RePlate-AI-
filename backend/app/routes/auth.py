from fastapi import APIRouter, Depends, Request, Response
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..exceptions import ERROR_RESPONSES, NotFoundError, UnauthorizedError
from ..models.models import User
from ..ratelimit import SlidingWindowLimiter
from ..schemas.schemas import (
    DemoLoginRequest,
    LoginRequest,
    MessageOut,
    PasswordResetConfirm,
    PasswordResetRequest,
    RefreshRequest,
    RegisterRequest,
    TokenRequest,
    TokenResponse,
    UserOut,
)
from ..security import create_access_token
from ..services import accounts, sessions

router = APIRouter(prefix="/api/auth", tags=["Authentication"], responses={k: ERROR_RESPONSES[k] for k in (401, 422)})

# Failed sign-ins per account email, and (looser, since NAT/offices share IPs) per client IP.
login_limiter = SlidingWindowLimiter(settings.login_max_attempts, settings.login_window_seconds, name="login")
ip_login_limiter = SlidingWindowLimiter(settings.login_max_attempts * 4, settings.login_window_seconds, name="login_ip")
# Emails sent (reset / verification) per address and per IP, to prevent mail bombing.
mail_limiter = SlidingWindowLimiter(3, 15 * 60, name="mail")


def _ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _ua(request: Request) -> str | None:
    return request.headers.get("user-agent")


def _login(db: Session, request: Request, email: str, password: str) -> User:
    email_key, ip_key = f"email:{email.strip().lower()}", f"ip:{_ip(request)}"
    login_limiter.check(email_key)
    ip_login_limiter.check(ip_key)
    try:
        user = accounts.authenticate(db, email, password)
    except UnauthorizedError:
        login_limiter.hit(email_key)
        ip_login_limiter.hit(ip_key)
        raise
    login_limiter.reset(email_key)
    return user


@router.post("/register", response_model=TokenResponse, status_code=201, summary="Create a donor or NGO account",
             responses={409: ERROR_RESPONSES[409]})
def register(data: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    """Self-service sign-up for donors and NGOs. A verification email is sent.
    NGO accounts create their NGO in **pending** verification; it cannot accept
    donations until an admin verifies it."""
    user = accounts.register_user(db, data)
    sessions.send_verification_email(db, user)
    return sessions.start_session(db, user, _ua(request))


@router.post("/login", response_model=TokenResponse, summary="Sign in with email and password (JSON)",
             responses={429: ERROR_RESPONSES[429]})
def login(data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    """Rate limited: repeated failures for one email or IP return **429** with `Retry-After`."""
    return sessions.start_session(db, _login(db, request, data.email, data.password), _ua(request))


@router.post("/token", summary="OAuth2 password flow (used by the Swagger 'Authorize' button)",
             responses={429: ERROR_RESPONSES[429]})
def token(request: Request, form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = _login(db, request, form.username, form.password)
    access_token, expires_in = create_access_token(user.id, user.role.value, user.token_version)
    return {"access_token": access_token, "token_type": "bearer", "expires_in": expires_in}


@router.post("/refresh", response_model=TokenResponse, summary="Exchange a refresh token for new tokens (rotation)")
def refresh(data: RefreshRequest, request: Request, db: Session = Depends(get_db)):
    """Each refresh token works once. Re-using an already rotated token revokes
    the whole session (`refresh_token_reused`)."""
    return sessions.rotate(db, data.refresh_token, _ua(request))


@router.post("/logout", status_code=204, summary="End this session (revoke its refresh token)")
def logout(data: RefreshRequest, db: Session = Depends(get_db)):
    """Works without a valid access token so an expired session can still be closed.
    The short-lived access token stays valid until it expires (at most `ACCESS_TOKEN_MINUTES`)."""
    sessions.logout(db, data.refresh_token)
    return Response(status_code=204)


@router.post("/logout-all", status_code=204, summary="End every session of the current user")
def logout_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Revokes all refresh tokens and immediately invalidates all access tokens."""
    sessions.logout_everywhere(db, user)
    return Response(status_code=204)


@router.get("/me", response_model=UserOut, summary="Current user")
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/verify-email", response_model=UserOut, summary="Confirm an email address with the emailed token",
             responses={422: ERROR_RESPONSES[422]})
def verify_email(data: TokenRequest, db: Session = Depends(get_db)):
    return sessions.verify_email(db, data.token)


@router.post("/resend-verification", response_model=MessageOut, summary="Send a new verification email",
             responses={429: ERROR_RESPONSES[429]})
def resend_verification(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.email_verified:
        return MessageOut(message="Email address already verified.")
    keys = (f"verify:{user.id}", f"ip:{_ip(request)}")
    mail_limiter.check(*keys)
    mail_limiter.hit(*keys)
    sessions.send_verification_email(db, user)
    return MessageOut(message="Verification email sent.")


@router.post("/password-reset/request", response_model=MessageOut, status_code=202,
             summary="Email a password reset link", responses={429: ERROR_RESPONSES[429]})
def password_reset_request(data: PasswordResetRequest, request: Request, db: Session = Depends(get_db)):
    """Always answers the same way, whether or not the email has an account."""
    keys = (f"reset:{data.email.strip().lower()}", f"ip:{_ip(request)}")
    mail_limiter.check(*keys)
    mail_limiter.hit(*keys)
    sessions.request_password_reset(db, data.email)
    return MessageOut(message="If an account exists for that email, a reset link has been sent.")


@router.post("/password-reset/confirm", response_model=MessageOut, summary="Set a new password with the emailed token",
             responses={422: ERROR_RESPONSES[422]})
def password_reset_confirm(data: PasswordResetConfirm, db: Session = Depends(get_db)):
    """Single use. Signs the user out of every existing session."""
    sessions.confirm_password_reset(db, data.token, data.new_password)
    return MessageOut(message="Password updated. Please sign in with your new password.")


@router.post("/demo-login", response_model=TokenResponse, summary="Sign in as a seeded demo account (DEMO_MODE only)",
             responses={404: {"description": "Demo mode disabled or demo accounts not seeded"}})
def demo_login(data: DemoLoginRequest, request: Request, db: Session = Depends(get_db)):
    """Powers the frontend's demo role switcher. Disabled (404) when
    `DEMO_MODE=false`, which is the default with `ENV=production`."""
    if not settings.demo_mode:
        raise NotFoundError("Not found")
    return sessions.start_session(db, accounts.demo_user(db, data.role), _ua(request))
