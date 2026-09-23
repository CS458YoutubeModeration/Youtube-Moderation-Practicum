from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.database import get_db

router = APIRouter(
    prefix="/comments",
    tags=["comments"],
)


@router.get("/{comment_id}")
def get_comment(comment_id: str, db: Session = Depends(get_db)):
    return []

@router.get("/{video_id}")
def get_comments_by_video(video_id: str, db: Session = Depends(get_db)):
    return []

@router.get("/{channel_id}")
def get_comments_by_channel(channel_id: str, db: Session = Depends(get_db)):
    return []