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