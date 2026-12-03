# app/services/scan_operations/channels.py
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.db.models.channel import Channel
from app.integrations.youtube.channels import get_youtube_channel


def refresh_channel_information(
    db: Session,
    channel_id: str,
    api_key: str,
) -> dict:
    channel = db.get(Channel, channel_id)

    if channel is None:
        raise ValueError(f"Channel {channel_id} was not found.")

    youtube_channel = get_youtube_channel(api_key, channel_id)

    if youtube_channel is None:
        raise ValueError(
            f"YouTube channel {channel_id} was not found."
        )

    snippet = youtube_channel.get("snippet", {})
    statistics = youtube_channel.get("statistics", {})
    thumbnails = snippet.get("thumbnails", {})

    # Prefer the highest-resolution available thumbnail.
    thumbnail = (
        thumbnails.get("high")
        or thumbnails.get("medium")
        or thumbnails.get("default")
    )

    channel.channel_name = snippet.get(
        "title",
        channel.channel_name,
    )

    if thumbnail:
        channel.profile_pic = thumbnail.get("url")

    custom_url = snippet.get("customUrl")

    if custom_url and custom_url.startswith("@"):
        channel.channel_url = (
            f"https://www.youtube.com/{custom_url}"
        )
    else:
        channel.channel_url = (
            f"https://www.youtube.com/channel/{channel_id}"
        )

    if "viewCount" in statistics:
        channel.total_views = int(statistics["viewCount"])

    if "subscriberCount" in statistics:
        channel.sub_count = int(statistics["subscriberCount"])

    if "videoCount" in statistics:
        channel.video_count = int(statistics["videoCount"])

    db.flush()

    return {
        "channel_id": channel.channel_id,
        "channel_name": channel.channel_name,
        "video_count": channel.video_count,
        "total_views": channel.total_views,
        "sub_count": channel.sub_count,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
