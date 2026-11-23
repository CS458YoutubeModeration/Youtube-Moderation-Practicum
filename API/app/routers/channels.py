# app/routers/channels.py
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Response,
    status,
)
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_account
from app.db.database import get_db
from app.db.models.account import Account
from app.db.schemas.channel import ChannelCreate
from app.services.channel_service import (
    add_channel,
    list_channels,
    remove_channel,
)

router = APIRouter(
    prefix="/channels",
    tags=["Channels"],
)


def _handle_permission_error(exc: PermissionError):
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=str(exc),
    ) from exc


@router.get("/")
def get_channels(
    workspace_id: int = Query(...),
    current_account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
):
    try:
        return list_channels(
            db=db,
            account_id=current_account.account_id,
            workspace_id=workspace_id,
        )
    except PermissionError as exc:
        _handle_permission_error(exc)


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_channel(
    request: ChannelCreate,
    workspace_id: int = Query(...),
    current_account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
):
    try:
        return add_channel(
            db=db,
            account_id=current_account.account_id,
            workspace_id=workspace_id,
            channel_input=request.channel_input,
        )
    except PermissionError as exc:
        _handle_permission_error(exc)


@router.delete("/{channel_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_channel(
    channel_id: str,
    workspace_id: int = Query(...),
    current_account: Account = Depends(get_current_account),
    db: Session = Depends(get_db),
):
    try:
        remove_channel(
            db=db,
            account_id=current_account.account_id,
            workspace_id=workspace_id,
            channel_id=channel_id,
        )
    except PermissionError as exc:
        _handle_permission_error(exc)

    return Response(status_code=status.HTTP_204_NO_CONTENT)