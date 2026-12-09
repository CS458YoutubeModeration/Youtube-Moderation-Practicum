# app/services/youtube_key_service.py
from fastapi import HTTPException, status
from googleapiclient.errors import HttpError

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.crypto import (
    EncryptionNotConfiguredError,
    decrypt_secret,
    encrypt_secret,
)
from app.db.database import SessionLocal
from app.db.models.account import Account
from app.db.models.workspace import Workspace
from app.db.models.workspace_member import WorkspaceMember
from app.integrations.youtube.client import get_youtube_client
from app.integrations.youtube.key_chain import (
    ApiKeyCandidate,
    YouTubeKeyChain,
)


# Any public channel works; this one is Google's "YouTube" channel.
_VALIDATION_CHANNEL_ID = "UC_x5XG1OV2P6uZZ5FSM9Ttw"


class MissingYouTubeApiKeyError(RuntimeError):
    pass


def validate_youtube_api_key(api_key: str) -> None:
    try:
        (
            get_youtube_client(api_key)
            .channels()
            .list(part="id", id=_VALIDATION_CHANNEL_ID)
            .execute()
        )
    except HttpError as exc:
        if exc.resp.status in (400, 403):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="YouTube rejected this API key.",
            ) from exc

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach YouTube to verify the API key.",
        ) from exc


def _encrypt_api_key(api_key: str) -> str:
    try:
        return encrypt_secret(api_key.strip())
    except EncryptionNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=(
                "The server cannot store API keys because "
                "ENCRYPTION_KEY is not configured."
            ),
        ) from exc


def set_workspace_api_key(workspace: Workspace, api_key: str) -> None:
    """Encrypt and store the key on the workspace. Does not commit."""
    workspace.youtube_api_key_encrypted = _encrypt_api_key(api_key)


def set_account_api_key(account: Account, api_key: str) -> None:
    """Encrypt and store a personal key on the account. Does not commit."""
    account.youtube_api_key_encrypted = _encrypt_api_key(api_key)


def _decrypt_or_none(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return decrypt_secret(value)
    except Exception:
        return None


def _last4(value: str | None) -> str | None:
    key = _decrypt_or_none(value)
    return key[-4:] if key else None


def _shared_backup_members(
    db: Session,
    workspace_id: int,
) -> list[tuple[WorkspaceMember, Account]]:
    """Active members who share a saved personal key with the workspace.

    Members who left or were removed are excluded, so their key stops
    being used as soon as their membership ends.
    """
    return list(
        db.execute(
            select(WorkspaceMember, Account)
            .join(Account, Account.account_id == WorkspaceMember.account_id)
            .where(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.status == "active",
                WorkspaceMember.personal_key_use == "shared",
                Account.is_active.is_(True),
                Account.youtube_api_key_encrypted.is_not(None),
            )
            .order_by(WorkspaceMember.joined_at, WorkspaceMember.id)
        ).all()
    )


def get_workspace_key_candidates(
    db: Session,
    workspace_id: int,
    requested_by_account_id: int | None = None,
) -> list[ApiKeyCandidate]:
    """Keys to try for a workspace, in order:

    1. the workspace's own key
    2. the shared backup key of the account that started the work
    3. other members' shared backup keys, earliest member first
    4. the server-wide default key
    5. the personal key of the account that started the work, if its
       setting for this workspace is "own". A key set to "own" is only ever
       a last resort for that account's own requests; one set to "never"
       is not used at all.
    """
    candidates: list[ApiKeyCandidate] = []

    workspace = db.get(Workspace, workspace_id)
    workspace_key = _decrypt_or_none(
        workspace.youtube_api_key_encrypted if workspace else None
    )
    if workspace_key:
        candidates.append(ApiKeyCandidate(workspace_key, "workspace"))

    members = _shared_backup_members(db, workspace_id)
    members.sort(
        key=lambda row: row[1].account_id != requested_by_account_id
    )
    for _membership, account in members:
        key = _decrypt_or_none(account.youtube_api_key_encrypted)
        if key:
            candidates.append(
                ApiKeyCandidate(
                    key,
                    "member",
                    account_id=account.account_id,
                    username=account.username,
                )
            )

    if settings.youtube_api_key:
        candidates.append(
            ApiKeyCandidate(settings.youtube_api_key, "server")
        )

    requester_membership = (
        db.scalar(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == workspace_id,
                WorkspaceMember.account_id == requested_by_account_id,
                WorkspaceMember.status == "active",
            )
        )
        if requested_by_account_id is not None
        else None
    )
    if (
        requester_membership is not None
        and requester_membership.personal_key_use == "own"
    ):
        requester = db.get(Account, requested_by_account_id)
        personal_key = (
            _decrypt_or_none(requester.youtube_api_key_encrypted)
            if requester is not None and requester.is_active
            else None
        )
        if personal_key:
            candidates.append(
                ApiKeyCandidate(
                    personal_key,
                    "personal",
                    account_id=requester.account_id,
                    username=requester.username,
                )
            )

    return candidates


def _log_key_switch(
    workspace_id: int,
    context: str,
    previous: ApiKeyCandidate | None,
    current: ApiKeyCandidate,
) -> None:
    """Record in the moderation log that a member's backup key was used.

    Only switches to a backup key are logged. The key is identified by its
    last 4 characters, as on the Settings page; whose key it is is never
    recorded.

    Uses its own session so the entry is kept even if the work that
    triggered the switch is rolled back later.
    """
    if current.source not in ("member", "personal"):
        return

    # Imported here to avoid a circular import at module load.
    from app.services.ModLogService import API_KEY_SWITCHED, log_action

    if previous is None:
        reason = "the earlier keys are out of quota for today"
    else:
        reason = f"{previous.label} ran out of quota"

    try:
        with SessionLocal() as log_db:
            log_action(
                log_db,
                action=API_KEY_SWITCHED,
                content=(
                    f"{context} used a backup API key ending in "
                    f"{current.last4} because {reason}."
                ),
                workspace_id=workspace_id,
                # Left empty on purpose: the scan starter's own shared key
                # is tried first, so naming them would hint whose key this
                # is.
                account_id=None,
                details={
                    "context": context,
                    "backup_key_last4": current.last4,
                    "previous_key": (
                        None
                        if previous is None
                        else {
                            "source": previous.source,
                            "last4": previous.last4,
                        }
                    ),
                },
            )
            log_db.commit()
    except Exception:
        # Logging must never stop a scan.
        pass


def build_workspace_key_chain(
    db: Session,
    workspace_id: int,
    requested_by_account_id: int | None = None,
    context: str = "A YouTube request",
) -> YouTubeKeyChain:
    candidates = get_workspace_key_candidates(
        db,
        workspace_id,
        requested_by_account_id,
    )
    if not candidates:
        raise MissingYouTubeApiKeyError(
            "No YouTube API key is configured for this workspace. "
            "Add one in Settings."
        )

    return YouTubeKeyChain(
        candidates,
        on_switch=lambda previous, current: _log_key_switch(
            workspace_id,
            context,
            previous,
            current,
        ),
    )


def get_api_key_status(
    db: Session,
    workspace: Workspace,
    account_id: int,
) -> dict:
    account = db.get(Account, account_id)
    membership = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace.id,
            WorkspaceMember.account_id == account_id,
        )
    )
    has_key = bool(workspace.youtube_api_key_encrypted)

    return {
        "has_key": has_key,
        "last4": _last4(workspace.youtube_api_key_encrypted),
        "using_fallback": not has_key and bool(settings.youtube_api_key),
        # A count only: who shares a key is not revealed here.
        "backup_key_count": len(
            _shared_backup_members(db, workspace.id)
        ),
        "has_personal_key": bool(
            account and account.youtube_api_key_encrypted
        ),
        "personal_key_use": (
            membership.personal_key_use if membership else "own"
        ),
    }


def get_account_api_key_status(account: Account) -> dict:
    return {
        "has_key": bool(account.youtube_api_key_encrypted),
        "last4": _last4(account.youtube_api_key_encrypted),
    }
