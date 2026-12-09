# app/routers/auth.py
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from fastapi import (
    APIRouter,
    Body,
    Depends,
    HTTPException,
    Response,
    Request,
    status,
)
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError

from app.db.database import get_db
from app.db.models import (
    Account,
    Workspace,
    WorkspaceMember,
    UserSession,
)
from app.db.schemas.auth import (
    PasswordChangeRequest,
    UsernameUpdate,
    RegisterRequest,
    LoginRequest,
    AuthResponse,
    ExtensionAuthResponse,
    AccountResponse,
)
from app.core.config import settings
from app.db.schemas.workspace import (
    AccountApiKeyStatus,
    YouTubeApiKeyUpdate,
)
from app.services.ModLogService import rename_account_in_logs
from app.services.youtube_key_service import (
    get_account_api_key_status,
    set_account_api_key,
    set_workspace_api_key,
    validate_youtube_api_key,
)
from app.core.dependencies import get_current_account
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    hash_refresh_token,
)


router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE = "refresh_token"


class RefreshTokenPayload(BaseModel):
    refresh_token: str | None = None


def is_extension_request(request: Request) -> bool:
    origin = request.headers.get("origin", "")
    client = request.headers.get("x-channelside-client", "").lower()
    return (
        origin.startswith(("chrome-extension://", "moz-extension://"))
        or client == "extension"
    )


def set_refresh_cookie(response: Response, token: str):
    response.set_cookie(
        key=REFRESH_COOKIE,
        value=token,
        httponly=True,
        secure=settings.cookie_secure,
        # Frontend and API on different domains (e.g. two onrender.com
        # subdomains) need SameSite=None, which browsers only allow with Secure.
        samesite="none" if settings.cookie_secure else "lax",
        max_age=settings.refresh_token_expire_days * 86400,
        path="/auth",
    )


def clear_refresh_cookie(response: Response, cross_site: bool = False):
    response.delete_cookie(
        key=REFRESH_COOKIE,
        path="/auth",
        httponly=True,
        secure=settings.cookie_secure or cross_site,
        samesite="none" if (cross_site or settings.cookie_secure) else "lax",
    )


def create_session(
    db: Session,
    account_id: int,
    family_id: str | None = None,
) -> str:
    token = create_refresh_token()

    now = datetime.now(timezone.utc)

    session = UserSession(
        account_id=account_id,
        family_id=family_id or str(uuid4()),
        token_hash=hash_refresh_token(token),
        created_at=now,
        expires_at=now + timedelta(
            days=settings.refresh_token_expire_days
        ),
    )

    db.add(session)

    return token


def create_auth_response(account: Account) -> AuthResponse:
    return AuthResponse(
        access_token=create_access_token(account.account_id),
        account=AccountResponse.model_validate(account),
    )


@router.post(
    "/register",
    response_model=None,
    status_code=status.HTTP_201_CREATED,
)
def register(
    data: RegisterRequest,
    response: Response,
    request: Request,
    db: Session = Depends(get_db),
):
    # Check the optional key before creating anything, so a bad key
    # leaves no half-registered account behind.
    if data.youtube_api_key:
        validate_youtube_api_key(data.youtube_api_key)

    account = Account(
        username=data.username.strip(),
        email=str(data.email).lower(),
        password_hash=hash_password(data.password),
        is_active=True,
    )

    try:
        db.add(account)
        db.flush()

        workspace = Workspace(
            name=f"{account.username}'s Workspace",
            owner_id=account.account_id,
        )

        db.add(workspace)
        db.flush()

        if data.youtube_api_key:
            set_workspace_api_key(workspace, data.youtube_api_key)

        owner_membership = WorkspaceMember(
            workspace_id=workspace.id,
            account_id=account.account_id,
            role="owner",
            status="active",
        )

        db.add(owner_membership)

        refresh_token = create_session(
            db,
            account.account_id,
        )

        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username or email is already registered",
        )

    auth_response = create_auth_response(account)
    if is_extension_request(request):
        return {
            **auth_response.model_dump(),
            "refresh_token": refresh_token,
        }

    set_refresh_cookie(response, refresh_token)
    return auth_response


@router.post("/login", response_model=None)
def login(
    data: LoginRequest,
    response: Response,
    request: Request,
    db: Session = Depends(get_db),
):
    email = str(data.email).lower()

    account = db.scalar(
        select(Account).where(Account.email == email)
    )

    if (
        account is None
        or not verify_password(data.password, account.password_hash)
        or not account.is_active
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    refresh_token = create_session(
        db,
        account.account_id,
    )

    db.commit()

    auth_response = create_auth_response(account)
    if is_extension_request(request):
        return {
            **auth_response.model_dump(),
            "refresh_token": refresh_token,
        }

    set_refresh_cookie(response, refresh_token)
    return auth_response


@router.post("/refresh", response_model=None)
def refresh(
    response: Response,
    request: Request,
    payload: RefreshTokenPayload | None = Body(None),
    db: Session = Depends(get_db),
):
    extension_request = is_extension_request(request)
    token = (
        payload.refresh_token if extension_request and payload else None
    ) or request.cookies.get(REFRESH_COOKIE)

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token missing",
        )

    token_hash = hash_refresh_token(token)

    session = db.scalar(
        select(UserSession)
        .where(UserSession.token_hash == token_hash)
        .with_for_update()
    )

    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    now = datetime.now(timezone.utc)

    # Reuse of a rotated or revoked token indicates
    # possible refresh-token theft.
    if session.revoked_at is not None:
        db.execute(
            update(UserSession)
            .where(UserSession.family_id == session.family_id)
            .values(revoked_at=now)
        )
        db.commit()

        clear_refresh_cookie(response, cross_site=extension_request)

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token reuse detected. Please log in again.",
        )

    if session.expires_at <= now:
        session.revoked_at = now
        db.commit()

        clear_refresh_cookie(response, cross_site=extension_request)

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token expired",
        )

    account = db.get(Account, session.account_id)

    if account is None or not account.is_active:
        db.execute(
            update(UserSession)
            .where(UserSession.family_id == session.family_id)
            .values(revoked_at=now)
        )
        db.commit()

        clear_refresh_cookie(response, cross_site=extension_request)

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is unavailable",
        )

    new_token = create_refresh_token()

    new_session = UserSession(
        account_id=account.account_id,
        family_id=session.family_id,
        token_hash=hash_refresh_token(new_token),
        created_at=now,
        expires_at=now + timedelta(
            days=settings.refresh_token_expire_days
        ),
    )

    db.add(new_session)
    db.flush()

    session.revoked_at = now
    session.replaced_by_id = new_session.id

    db.commit()

    auth_response = create_auth_response(account)
    if extension_request:
        return {
            **auth_response.model_dump(),
            "refresh_token": new_token,
        }

    set_refresh_cookie(response, new_token)
    return auth_response


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    response: Response,
    request: Request,
    payload: RefreshTokenPayload | None = Body(None),
    db: Session = Depends(get_db),
):
    extension_request = is_extension_request(request)
    token = (
        payload.refresh_token if extension_request and payload else None
    ) or request.cookies.get(REFRESH_COOKIE)

    if token:
        session = db.scalar(
            select(UserSession)
            .where(
                UserSession.token_hash == hash_refresh_token(token)
            )
            .with_for_update()
        )

        if session and session.revoked_at is None:
            session.revoked_at = datetime.now(timezone.utc)
            db.commit()

    clear_refresh_cookie(response, cross_site=extension_request)


@router.post("/logout-all", status_code=status.HTTP_204_NO_CONTENT)
def logout_all(
    response: Response,
    current_account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)

    db.execute(
        update(UserSession)
        .where(
            UserSession.account_id == current_account.account_id,
            UserSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )

    db.commit()

    clear_refresh_cookie(response)


@router.post("/extension-session", response_model=ExtensionAuthResponse)
def create_extension_session(
    current_account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
):
    refresh_token = create_session(
        db,
        current_account.account_id,
    )
    db.commit()

    auth_response = create_auth_response(current_account)
    return ExtensionAuthResponse(
        access_token=auth_response.access_token,
        token_type=auth_response.token_type,
        account=auth_response.account,
        refresh_token=refresh_token,
    )


@router.get("/me", response_model=AccountResponse)
def get_me(
    current_account: Account = Depends(get_current_account),
):
    return current_account


@router.patch("/me/username", response_model=AccountResponse)
def change_username(
    data: UsernameUpdate,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    account = db.get(Account, current_account.account_id)

    if data.username == account.username:
        return account

    # Treat names that differ only by case as the same, so two accounts
    # cannot look identical.
    taken = db.scalar(
        select(Account.account_id).where(
            func.lower(Account.username) == data.username.lower(),
            Account.account_id != account.account_id,
        )
    )
    if taken is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That username is already taken.",
        )

    old_username = account.username
    account.username = data.username
    # Update past log entries in the same transaction. No log entry is
    # written for the rename itself.
    rename_account_in_logs(
        db,
        account.account_id,
        old_username,
        data.username,
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That username is already taken.",
        )

    db.refresh(account)
    return account


@router.post("/me/password", response_model=None)
def change_password(
    data: PasswordChangeRequest,
    response: Response,
    request: Request,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    """
    Change the password after checking the current one.

    Every existing session is ended, so other devices have to sign in
    again. This device gets a new session in the response, as on login.
    """
    account = db.get(Account, current_account.account_id)

    # 400 rather than 401: the web client treats 401 as an expired login.
    if not verify_password(data.current_password, account.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your current password is incorrect.",
        )

    if data.new_password == data.current_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Choose a new password that is different from the current one.",
        )

    account.password_hash = hash_password(data.new_password)

    db.execute(
        update(UserSession)
        .where(
            UserSession.account_id == account.account_id,
            UserSession.revoked_at.is_(None),
        )
        .values(revoked_at=datetime.now(timezone.utc))
    )

    refresh_token = create_session(db, account.account_id)
    db.commit()

    auth_response = create_auth_response(account)
    if is_extension_request(request):
        return {
            **auth_response.model_dump(),
            "refresh_token": refresh_token,
        }

    set_refresh_cookie(response, refresh_token)
    return auth_response


# Personal YouTube API key. It is only used in workspaces where the account
# has turned on sharing it as a backup.
@router.get("/me/youtube-api-key", response_model=AccountApiKeyStatus)
def get_my_youtube_api_key_status(
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    account = db.get(Account, current_account.account_id)
    return get_account_api_key_status(account)


@router.put("/me/youtube-api-key", response_model=AccountApiKeyStatus)
def set_my_youtube_api_key(
    data: YouTubeApiKeyUpdate,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    validate_youtube_api_key(data.api_key)
    account = db.get(Account, current_account.account_id)
    set_account_api_key(account, data.api_key)
    db.commit()
    return get_account_api_key_status(account)


@router.delete("/me/youtube-api-key", response_model=AccountApiKeyStatus)
def delete_my_youtube_api_key(
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    # Sharing choices are kept, but a member without a key is never used
    # as a backup.
    account = db.get(Account, current_account.account_id)
    account.youtube_api_key_encrypted = None
    db.commit()
    return get_account_api_key_status(account)
