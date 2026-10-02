from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.database import get_db

router = APIRouter(
    prefix="/comments",
    tags=["comments"],
)


@router.get("/?c={comment_id}")
def get_comment(comment_id: str, db: Session = Depends(get_db)):
    return []

@router.get("/?v={video_id}")
def get_comments_by_video(video_id: str, db: Session = Depends(get_db)):
    return []

@router.get("/?ch={channel_id}")
def get_comments_by_channel(channel_id: str, db: Session = Depends(get_db)):
    return []