# app/services/scan_operations/videos.py
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models.channel import Channel
from app.db.models.video import Video

from app.integrations.youtube.channels import get_youtube_channel
from app.integrations.youtube.videos import (
    get_youtube_channel_uploads,
    get_youtube_videos,
)


def parse_youtube_datetime(value: str | None) -> datetime | None:
    if not value:
        return None

    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed.astimezone(timezone.utc).replace(tzinfo=None)


def refresh_video_information(
    db: Session,
    channel_id: str,
    api_key: str,
) -> dict:
    channel = db.get(Channel, channel_id)

    if channel is None:
        raise ValueError(f"Channel not found: {channel_id}")

    youtube_channel = get_youtube_channel(api_key, channel_id)

    if not youtube_channel:
        raise ValueError(
            f"Could not retrieve YouTube channel: {channel_id}"
        )

    uploads_playlist_id = (
        youtube_channel
        .get("contentDetails", {})
        .get("relatedPlaylists", {})
        .get("uploads")
    )

    if not uploads_playlist_id:
        raise ValueError(
            f"Channel {channel_id} does not have an uploads playlist."
        )

    # Step 1: Discover all video IDs in the uploads playlist.
    video_ids = []
    page_token = None

    while True:
        response = get_youtube_channel_uploads(
            api_key=api_key,
            uploads_playlist_id=uploads_playlist_id,
            page_token=page_token,
        )

        for item in response.get("items", []):
            video_id = (
                item.get("contentDetails", {}).get("videoId")
            )

            if video_id:
                video_ids.append(video_id)

        page_token = response.get("nextPageToken")

        if not page_token:
            break

    # Remove duplicate IDs while preserving order
    video_ids = list(dict.fromkeys(video_ids))

    # Retrieve metadata in batches of up to 50
    youtube_videos = get_youtube_videos(api_key, video_ids)

    # Load the existing local videos for this channel
    existing_videos = {
        video.id: video
        for video in db.scalars(
            select(Video).where(Video.channel_id == channel_id)
        ).all()
    }

    result = {
        "channel_id": channel_id,
        "videos_discovered": len(video_ids),
        "videos_returned": len(youtube_videos),
        "videos_created": 0,
        "videos_updated": 0,
        "videos_not_found": 0,
    }

    for youtube_video in youtube_videos:
        video_id = youtube_video["id"]
        snippet = youtube_video.get("snippet", {})
        statistics = youtube_video.get("statistics", {})

        video = existing_videos.get(video_id)

        if video is None:
            video = Video(
                id=video_id,
                channel_id=channel_id,
                url=f"https://www.youtube.com/watch?v={video_id}",
            )
            db.add(video)
            existing_videos[video_id] = video
            result["videos_created"] += 1
        else:
            result["videos_updated"] += 1

        video.url = f"https://www.youtube.com/watch?v={video_id}"
        video.title = snippet.get("title")
        video.description = snippet.get("description")
        video.thumbnail_url = get_thumbnail_url(snippet.get("thumbnails", {}))

        video.channel_id = channel_id
        video.channel_title = snippet.get("channelTitle")

        video.published_at = parse_youtube_datetime(
            snippet.get("publishedAt")
        )

        video.view_count = int(statistics["viewCount"]) if "viewCount" in statistics else None
        video.like_count = int(statistics["likeCount"]) if "likeCount" in statistics else None
        video.comment_count = int(statistics["commentCount"]) if "commentCount" in statistics else None

        video.fetched_at = datetime.now(timezone.utc).replace(tzinfo=None)
        video.last_scanned_at = datetime.now(timezone.utc).replace(
            tzinfo=None
        )

    result["videos_not_found"] = (
        result["videos_discovered"] - result["videos_returned"]
    )

    db.flush()

    return result


def get_thumbnail_url(thumbnails: dict) -> str | None:
    for quality in ("maxres", "standard", "high", "medium", "default"):
        thumbnail = thumbnails.get(quality)

        if thumbnail and thumbnail.get("url"):
            return thumbnail["url"]

    return None
