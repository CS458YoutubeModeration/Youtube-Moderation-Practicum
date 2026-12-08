# app/services/scan_operations/comments.py

from datetime import datetime, timedelta, timezone

from googleapiclient.errors import HttpError

from app.integrations.youtube.key_chain import QuotaExhaustedError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models.channel import Channel
from app.db.models.comment import Comment
from app.db.models.video import Video

from app.integrations.youtube.comments import (
    get_youtube_comments,
    get_youtube_replies,
)


def parse_youtube_datetime(value: str | None) -> datetime | None:
    if not value:
        return None

    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))

    # The database models currently use timezone-naive DateTime columns.
    return parsed.astimezone(timezone.utc).replace(tzinfo=None)


def upsert_comment(
    db: Session,
    comment_data: dict,
    video_id: str,
    channel_id: str | None,
    parent_id: str | None = None,
) -> tuple[Comment, bool]:
    snippet = comment_data.get("snippet", {})
    author_channel = snippet.get("authorChannelId") or {}

    comment_id = comment_data["id"]

    comment = db.get(Comment, comment_id)
    created = comment is None

    if created:
        comment = Comment(
            id=comment_id,
            video_id=video_id,
        )
        db.add(comment)

    # YouTube-provided fields. Do not overwrite local moderation fields.
    comment.video_id = video_id
    comment.channel_id = channel_id
    comment.parent_id = parent_id

    comment.author_display_name = snippet.get("authorDisplayName")
    comment.author_profile_image_url = snippet.get("authorProfileImageUrl")
    comment.author_channel_url = snippet.get("authorChannelUrl")
    comment.author_channel_id = author_channel.get("value")

    comment.text_display = snippet.get("textDisplay")
    comment.text_original = snippet.get("textOriginal")

    comment.like_count = snippet.get("likeCount", 0)
    comment.can_rate = snippet.get("canRate")
    comment.viewer_rating = snippet.get("viewerRating")
    comment.moderation_status = snippet.get("moderationStatus")

    comment.published_at = parse_youtube_datetime(
        snippet.get("publishedAt")
    )
    comment.updated_at = parse_youtube_datetime(
        snippet.get("updatedAt")
    )

    return comment, created


def sync_video_comments(
    db: Session,
    video: Video,
    api_key: str,
) -> dict:
    result = {
        "video_id": video.id,
        "threads_processed": 0,
        "comments_created": 0,
        "comments_updated": 0,
        "replies_processed": 0,
        "status": "completed",
        "error": None,
    }

    page_token = None

    try:
        while True:
            response = get_youtube_comments(
                api_key=api_key,
                video_id=video.id,
                page_token=page_token,
            )

            for thread in response.get("items", []):
                thread_snippet = thread.get("snippet", {})
                top_level = thread_snippet.get("topLevelComment")

                if not top_level:
                    continue

                parent_id = top_level["id"]

                _, created = upsert_comment(
                    db=db,
                    comment_data=top_level,
                    video_id=video.id,
                    channel_id=video.channel_id,
                )

                if created:
                    result["comments_created"] += 1
                else:
                    result["comments_updated"] += 1

                result["threads_processed"] += 1

                total_replies = thread_snippet.get("totalReplyCount", 0)

                if not total_replies:
                    continue

                # commentThreads.list may return only a subset of replies.
                # comments.list retrieves the complete reply collection.
                reply_page_token = None
                while True:
                    reply_response = get_youtube_replies(
                        api_key=api_key,
                        parent_id=parent_id,
                        page_token=reply_page_token,
                    )

                    for reply_data in reply_response.get("items", []):
                        _, reply_created = upsert_comment(
                            db=db,
                            comment_data=reply_data,
                            video_id=video.id,
                            channel_id=video.channel_id,
                            parent_id=parent_id,
                        )

                        if reply_created:
                            result["comments_created"] += 1
                        else:
                            result["comments_updated"] += 1

                        result["replies_processed"] += 1

                    reply_page_token = reply_response.get("nextPageToken")
                    if not reply_page_token:
                        break

            # Commit after each thread page. This avoids losing an entire
            # video's progress if a later API request fails.
            db.commit()

            page_token = response.get("nextPageToken")
            if not page_token:
                break

    except QuotaExhaustedError:
        # Every key is out of quota, so the remaining videos would fail
        # too. Stop the operation instead of trying each of them.
        db.rollback()
        raise

    except HttpError as exc:
        db.rollback()

        # YouTube returns this when comments are disabled for a video.
        if b"commentsDisabled" in exc.content:
            result["status"] = "skipped"
            result["error"] = "Comments are disabled for this video."
        else:
            result["status"] = "failed"
            result["error"] = str(exc)

    except Exception as exc:
        db.rollback()
        result["status"] = "failed"
        result["error"] = str(exc)

    if result["status"] in {"completed", "skipped"}:
        video.last_scanned_at = datetime.now(timezone.utc).replace(
            tzinfo=None
        )

    return result


RECENT_COMMENT_SCAN_DAYS = 7


def refresh_channel_comments(
    db: Session,
    channel_id: str,
    api_key: str,
) -> dict:
    return _refresh_comments_for_videos(db, channel_id, api_key)


def refresh_recent_channel_comments(
    db: Session,
    channel_id: str,
    api_key: str,
    days: int = RECENT_COMMENT_SCAN_DAYS,
) -> dict:
    """Scan comments only on videos published within the last `days` days."""
    since = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(
        days=days
    )
    result = _refresh_comments_for_videos(
        db,
        channel_id,
        api_key,
        published_since=since,
    )
    result["since"] = since.isoformat()
    return result


def _refresh_comments_for_videos(
    db: Session,
    channel_id: str,
    api_key: str,
    published_since: datetime | None = None,
) -> dict:
    channel = db.get(Channel, channel_id)

    if channel is None:
        raise ValueError(f"Channel not found: {channel_id}")

    query = select(Video).where(Video.channel_id == channel_id)

    if published_since is not None:
        query = query.where(Video.published_at >= published_since)

    videos = db.scalars(query).all()

    result = {
        "channel_id": channel_id,
        "videos_processed": 0,
        "comments_created": 0,
        "comments_updated": 0,
        "replies_processed": 0,
        "videos_skipped": 0,
        "videos_failed": 0,
        "video_results": [],
    }

    for video in videos:
        video_result = sync_video_comments(db, video, api_key)
        result["video_results"].append(video_result)

        result["videos_processed"] += 1
        result["comments_created"] += video_result["comments_created"]
        result["comments_updated"] += video_result["comments_updated"]
        result["replies_processed"] += video_result["replies_processed"]

        if video_result["status"] == "skipped":
            result["videos_skipped"] += 1
        elif video_result["status"] == "failed":
            result["videos_failed"] += 1

    return result
