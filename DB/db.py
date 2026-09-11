from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from db.config import DATABASE_URL

engine = create_engine(DATABASE_URL, echo=False, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

Base = declarative_base()


def init_db():
    from app.models import Video, Comment
    Base.metadata.create_all(bind=engine)
