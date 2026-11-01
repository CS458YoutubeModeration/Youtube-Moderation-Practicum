# app/routers/videos.py
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.database import get_db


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

