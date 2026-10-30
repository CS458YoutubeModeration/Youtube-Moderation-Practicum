from sqlalchemy.orm import Session
from app.db.models import Video


def db_get_video(db: Session, video_id: str):
    # print(f"Looking up video ID: {video_id}")
    # print(f"Database URL: {db.get_bind().url.render_as_string(hide_password=True)}")

    video = db.get(Video, video_id)

    return video

def db_get_videos_by_channel(db: Session, channel_id: str):
    videos = db.query(Video).filter(Video.channel_id == channel_id).all()
    print(videos)
    return videos