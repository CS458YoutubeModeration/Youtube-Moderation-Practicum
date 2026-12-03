# app/services/youtube_key_service.py
from fastapi import HTTPException, status
from googleapiclient.errors import HttpError

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.crypto import (
    EncryptionNotConfiguredError,
    decrypt_secret,
    encrypt_secret,
)
from app.db.models.workspace import Workspace
from app.integrations.youtube.client import get_youtube_client


# Any public channel works; this one is Google's "YouTube" channel.
_VALIDATION_CHANNEL_ID = "UC_x5XG1OV2P6uZZ5FSM9Ttw"


class MissingYouTubeApiKeyError(RuntimeError):
    pass


def get_workspace_api_key(db: Session, workspace_id: int) -> str:
    """
    Return the workspace's YouTube API key, falling back to the
    server-wide YOUTUBE_API_KEY when the workspace has none.
    """
    workspace = db.get(Workspace, workspace_id)

    if workspace is not None and workspace.youtube_api_key_encrypted:
        return decrypt_secret(workspace.youtube_api_key_encrypted)

    if settings.youtube_api_key:
        return settings.youtube_api_key

    raise MissingYouTubeApiKeyError(
        "No YouTube API key is configured for this workspace. "
        "Add one in Settings."
    )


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


def set_workspace_api_key(workspace: Workspace, api_key: str) -> None:
    """Encrypt and store the key on the workspace. Does not commit."""
    try:
        workspace.youtube_api_key_encrypted = encrypt_secret(api_key.strip())
    except EncryptionNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=(
                "The server cannot store API keys because "
                "ENCRYPTION_KEY is not configured."
            ),
        ) from exc


def get_api_key_status(workspace: Workspace) -> dict:
    if workspace.youtube_api_key_encrypted:
        try:
            last4 = decrypt_secret(workspace.youtube_api_key_encrypted)[-4:]
        except Exception:
            last4 = None

        return {
            "has_key": True,
            "last4": last4,
            "using_fallback": False,
        }

    return {
        "has_key": False,
        "last4": None,
        "using_fallback": bool(settings.youtube_api_key),
    }
