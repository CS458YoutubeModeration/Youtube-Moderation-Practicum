from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.database import get_db
from app.services.video_service import db_get_video


router = APIRouter(
    prefix="/videos",
    tags=["videos"],
)


# @router.get("/")
# def get_videos(db: Session = Depends(get_db)):
#     return []

@router.get("/")
def get_video(v: str, db: Session = Depends(get_db)):
    print(f"get_video called with v={v}", flush=True)
    return db_get_video(db, v)

@router.get("/")
def get_videos_by_channel(ch: str, db: Session = Depends(get_db)):
    print(f"get_videos_by_channel called with ch={ch}", flush=True)
    return db_get_videos_by_channel(db, ch)