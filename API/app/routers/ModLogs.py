# app/routers/ModLogs.py
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_account
from app.db.database import get_db
from app.db.models import Account
from app.services.ModLogService import list_logs
from app.services.workspace_access import get_accessible_channel_ids


router = APIRouter(prefix="/mod-logs", tags=["Moderation Log"])


@router.get("/")
def get_mod_logs(
    workspace_id: int = Query(..., ge=1),
    action: Literal[
        "comment_flagged",
        "comment_unflagged",
        "video_excluded",
        "video_included",
        "moderator_added",
        "moderator_removed",
        "moderator_left",
        "channel_added",
        "channel_removed",
        "comment_reviewed",
        "comment_unreviewed",
        "invitation_created",
        "invitation_revoked",
        "api_key_switched",
    ] | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    # Confirms the account belongs to the workspace.
    try:
        get_accessible_channel_ids(
            db,
            current_account.account_id,
            workspace_id,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    return list_logs(
        db,
        workspace_id=workspace_id,
        action=action,
        page=page,
        page_size=page_size,
    )
