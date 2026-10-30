from fastapi import APIRouter, Depends, status, Response
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.schemas.channel import ChannelCreate
from app.services.channel_service import add_channel, list_channels, remove_channel

router = APIRouter(
    prefix="/channels",
    tags=["Channels"],
)


@router.get("/")
def get_channels(
    db: Session = Depends(get_db),
):
    return list_channels(db)


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_channel(
    request: ChannelCreate,
    db: Session = Depends(get_db),
):
    return add_channel(db, request.channel_input)


@router.delete("/{channel_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_channel(
    channel_id: str,
    db: Session = Depends(get_db),
):
    remove_channel(db, channel_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)