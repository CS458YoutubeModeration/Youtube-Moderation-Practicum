from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.database import get_db


router = APIRouter(
    prefix="/videos",
    tags=["videos"],
)


@router.get("/")
def get_videos(db: Session = Depends(get_db)):
    return []

@router.get("/?v={video_id}")
def get_video(video_id: str, db: Session = Depends(get_db)):
    return []

@router.get("/?ch={channel_id}")
def get_videos_by_channel(channel_id: str, db: Session = Depends(get_db)):
    return []