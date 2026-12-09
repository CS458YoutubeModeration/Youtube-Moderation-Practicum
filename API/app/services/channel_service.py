# app/services/channel_service.py
import math
from datetime import datetime, timedelta, timezone
import re
from urllib.parse import urlparse

from fastapi import HTTPException, status
from googleapiclient.errors import HttpError
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models.channel import Channel
from app.db.models.video import Video
from app.db.models.workspace_channel import WorkspaceChannel
from app.db.models.workspace_channel_access import WorkspaceChannelAccess
from app.db.models.workspace_permission import WorkspacePermission
from app.services.workspace_access import (
    get_active_membership,
    get_accessible_channel_ids,
)
from app.services.permission_service import require_permission
from app.services.ModLogService import log_channel_change
from app.integrations.youtube.key_chain import QuotaExhaustedError
from app.services.youtube_key_service import (
    MissingYouTubeApiKeyError,
    build_workspace_key_chain,
)
from app.integrations.youtube.channels import (
    get_youtube_channel,
    get_youtube_channel_by_handle,
    get_youtube_channel_by_username,
)


CHANNEL_ID_PATTERN = re.compile(r"^UC[\w-]{22}$")


def fetch_youtube_channel(
    channel_input: str,
    api_key: str,
) -> dict | None:
    value = channel_input.strip()

    if CHANNEL_ID_PATTERN.fullmatch(value):
        return get_youtube_channel(api_key, value)

    if value.startswith("@"):
        return get_youtube_channel_by_handle(api_key, value)

    if "://" in value or value.lower().startswith("www."):
        parsed = urlparse(
            value if "://" in value else f"https://{value}"
        )

        hostname = (parsed.hostname or "").lower()
        if hostname not in {
            "youtube.com",
            "www.youtube.com",
            "m.youtube.com",
            "youtube-nocookie.com",
            "www.youtube-nocookie.com",
        }:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Enter a valid YouTube channel URL, handle, or channel ID.",
            )

        path_parts = [
            part for part in parsed.path.split("/") if part
        ]

        if not path_parts:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="The URL does not identify a channel.",
            )

        first_part = path_parts[0]

        if first_part.startswith("@"):
            return get_youtube_channel_by_handle(api_key, first_part)

        if first_part == "channel" and len(path_parts) >= 2:
            channel_id = path_parts[1]

            if not CHANNEL_ID_PATTERN.fullmatch(channel_id):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="The channel ID in the URL is invalid.",
                )

            return get_youtube_channel(api_key, channel_id)

        if first_part == "user" and len(path_parts) >= 2:
            return get_youtube_channel_by_username(api_key, path_parts[1])

        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "Supported URLs include /@handle, "
                "/channel/CHANNEL_ID, and /user/username."
            ),
        )

    # A bare handle, without the @ prefix.
    if re.fullmatch(r"[\w.-]{1,100}", value):
        return get_youtube_channel_by_handle(api_key, value)

    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="Enter a valid YouTube channel URL, handle, or channel ID.",
    )


def serialize_channel(
    channel: Channel,
    video_comment_summary: dict | None = None,
) -> dict:
    summary = video_comment_summary or {}

    return {
        "channel_id": channel.channel_id,
        "channel_name": channel.channel_name,
        "channel_url": channel.channel_url,
        "profile_pic": channel.profile_pic,
        "video_count": channel.video_count,
        "total_views": channel.total_views,
        "sub_count": channel.sub_count,
        "date_created": channel.date_created.isoformat(),
        "is_bot": channel.is_bot,
        "saved_video_count": summary.get("saved_video_count", 0),
        "videos_with_comment_count": summary.get(
            "videos_with_comment_count",
            0,
        ),
        "video_comment_metadata_complete": summary.get(
            "video_comment_metadata_complete",
            False,
        ),
        "estimated_comment_thread_pages": summary.get(
            "estimated_comment_thread_pages"
        ),
        "videos_missing_comment_count": summary.get(
            "videos_missing_comment_count",
            0,
        ),
        "recent_video_count": summary.get("recent_video_count", 0),
        "recent_estimated_comment_thread_pages": summary.get(
            "recent_estimated_comment_thread_pages",
            0,
        ),
    }


def _require_workspace_owner(
    db: Session,
    account_id: int,
    workspace_id: int,
):
    membership = get_active_membership(db, account_id, workspace_id)

    if membership.role != "owner":
        raise PermissionError(
            "Only workspace owners can remove channels."
        )

    return membership


def list_channels(
    db: Session,
    account_id: int,
    workspace_id: int,
) -> list[dict]:
    accessible_ids = get_accessible_channel_ids(
        db,
        account_id,
        workspace_id,
    )

    if not accessible_ids:
        return []

    channels = db.scalars(
        select(Channel)
        .where(Channel.channel_id.in_(accessible_ids))
        .order_by(Channel.channel_name)
    ).all()

    video_comment_summaries = {}
    video_rows = db.execute(
        select(
            Video.channel_id,
            Video.comment_count,
            Video.published_at,
        ).where(
            Video.channel_id.in_(accessible_ids)
        )
    ).all()

    # Matches the window used by the "recent_comment_info" scan.
    recent_since = datetime.now(timezone.utc).replace(
        tzinfo=None
    ) - timedelta(days=7)

    for channel_id, comment_count, published_at in video_rows:
        summary = video_comment_summaries.setdefault(
            channel_id,
            {
                "saved_video_count": 0,
                "videos_with_comment_count": 0,
                "videos_missing_comment_count": 0,
                "estimated_comment_thread_pages": 0,
                "recent_video_count": 0,
                "recent_estimated_comment_thread_pages": 0,
            },
        )
        summary["saved_video_count"] += 1

        # commentThreads.list returns up to 100 threads per page.
        # YouTube's video comment total includes replies, so this is a
        # rough page estimate rather than an exact request count.
        video_pages = max(1, (max(0, comment_count or 0) + 99) // 100)

        if comment_count is None:
            summary["videos_missing_comment_count"] += 1
        else:
            summary["videos_with_comment_count"] += 1
            summary["estimated_comment_thread_pages"] += video_pages

        if published_at is not None and published_at >= recent_since:
            summary["recent_video_count"] += 1
            summary["recent_estimated_comment_thread_pages"] += video_pages

    for summary in video_comment_summaries.values():
        known_video_count = summary["videos_with_comment_count"]
        missing_video_count = summary["videos_missing_comment_count"]
        summary["video_comment_metadata_complete"] = (
            summary["saved_video_count"] > 0
            and missing_video_count == 0
        )

        if known_video_count > 0 and missing_video_count > 0:
            # Use the known videos' average page count to estimate saved
            # videos whose comment totals have not been fetched yet.
            average_pages_per_video = (
                summary["estimated_comment_thread_pages"]
                / known_video_count
            )
            summary["estimated_comment_thread_pages"] = math.ceil(
                summary["estimated_comment_thread_pages"]
                + average_pages_per_video * missing_video_count
            )
        elif known_video_count == 0 and summary["saved_video_count"] > 0:
            summary["estimated_comment_thread_pages"] = None

    return [
        serialize_channel(
            channel,
            video_comment_summaries.get(channel.channel_id),
        )
        for channel in channels
    ]


def add_channel(
    db: Session,
    account_id: int,
    workspace_id: int,
    channel_input: str,
) -> dict:
    require_permission(
        db,
        account_id,
        workspace_id,
        "add_channel",
        "workspace",
    )

    try:
        api_key = build_workspace_key_chain(
            db,
            workspace_id,
            requested_by_account_id=account_id,
            context="Adding a channel",
        )
    except MissingYouTubeApiKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    try:
        youtube_channel = fetch_youtube_channel(channel_input, api_key)
    except QuotaExhaustedError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except HttpError as exc:
        if exc.resp.status == 403:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="YouTube denied the request. Check API access and quota.",
            ) from exc

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The YouTube API request failed.",
        ) from exc

    if youtube_channel is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No YouTube channel was found for that input.",
        )

    channel_id = youtube_channel["id"]

    # The channel may already exist globally because another workspace
    # has collected its YouTube data.
    channel = db.get(Channel, channel_id)

    if channel is None:
        snippet = youtube_channel.get("snippet", {})
        statistics = youtube_channel.get("statistics", {})
        thumbnails = snippet.get("thumbnails", {})

        thumbnail = (
            thumbnails.get("high")
            or thumbnails.get("medium")
            or thumbnails.get("default")
            or {}
        )

        custom_url = snippet.get("customUrl")
        if custom_url and custom_url.startswith("@"):
            channel_url = f"https://www.youtube.com/{custom_url}"
        else:
            channel_url = (
                f"https://www.youtube.com/channel/{channel_id}"
            )

        channel = Channel(
            channel_id=channel_id,
            channel_name=snippet.get("title", "Unknown channel"),
            channel_url=channel_url,
            profile_pic=thumbnail.get("url"),
            video_count=int(statistics.get("videoCount", 0)),
            total_views=(
                int(statistics["viewCount"])
                if statistics.get("viewCount") is not None
                else None
            ),
            sub_count=int(statistics.get("subscriberCount", 0)),
            date_created=datetime.now(timezone.utc).replace(tzinfo=None),
            is_bot=False,
        )

        db.add(channel)
        db.flush()

    # Duplicate detection is now workspace-specific.
    existing_association = db.scalar(
        select(WorkspaceChannel).where(
            WorkspaceChannel.workspace_id == workspace_id,
            WorkspaceChannel.channel_id == channel_id,
        )
    )

    if existing_association is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This channel has already been added to this workspace.",
        )

    association = WorkspaceChannel(
        workspace_id=workspace_id,
        channel_id=channel_id,
    )

    db.add(association)

    try:
        db.flush()
        membership = get_active_membership(db, account_id, workspace_id)
        if membership.role != "owner":
            db.add(
                WorkspaceChannelAccess(
                    workspace_member_id=membership.id,
                    workspace_channel_id=association.id,
                    can_access=True,
                )
            )
        log_channel_change(
            db,
            workspace_id=workspace_id,
            account_id=account_id,
            added=True,
            channel_id=channel_id,
            channel=channel,
        )
        db.commit()
        db.refresh(channel)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This channel is already associated with this workspace.",
        ) from exc

    return serialize_channel(channel)


def remove_channel(
    db: Session,
    account_id: int,
    workspace_id: int,
    channel_id: str,
) -> None:
    _require_workspace_owner(db, account_id, workspace_id)

    association = db.scalar(
        select(WorkspaceChannel).where(
            WorkspaceChannel.workspace_id == workspace_id,
            WorkspaceChannel.channel_id == channel_id,
        )
    )

    if association is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Channel not found in this workspace.",
        )

    try:
        # Remove moderator access records before removing the association.
        db.execute(
            delete(WorkspaceChannelAccess).where(
                WorkspaceChannelAccess.workspace_channel_id
                == association.id
            )
        )
        db.execute(
            delete(WorkspacePermission).where(
                WorkspacePermission.scope_type == "channel",
                WorkspacePermission.scope_id == association.id,
            )
        )

        # Do not delete Channel. Its videos and comments are shared data.
        db.delete(association)
        log_channel_change(
            db,
            workspace_id=workspace_id,
            account_id=account_id,
            added=False,
            channel_id=channel_id,
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
