
from datetime import datetime, timezone
import re
from urllib.parse import urlparse

from fastapi import HTTPException, status
from googleapiclient.errors import HttpError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models.channel import Channel
from app.integrations.youtube.channels import (
    get_youtube_channel,
    get_youtube_channel_by_handle,
    get_youtube_channel_by_username,
)


CHANNEL_ID_PATTERN = re.compile(r"^UC[\w-]{22}$")


def fetch_youtube_channel(channel_input: str) -> dict | None:
    value = channel_input.strip()

    if CHANNEL_ID_PATTERN.fullmatch(value):
        return get_youtube_channel(value)

    if value.startswith("@"):
        return get_youtube_channel_by_handle(value)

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
            return get_youtube_channel_by_handle(first_part)

        if first_part == "channel" and len(path_parts) >= 2:
            channel_id = path_parts[1]

            if not CHANNEL_ID_PATTERN.fullmatch(channel_id):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="The channel ID in the URL is invalid.",
                )

            return get_youtube_channel(channel_id)

        if first_part == "user" and len(path_parts) >= 2:
            return get_youtube_channel_by_username(path_parts[1])

        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "Supported URLs include /@handle, "
                "/channel/CHANNEL_ID, and /user/username."
            ),
        )

    # A bare handle, without the @ prefix.
    if re.fullmatch(r"[\w.-]{1,100}", value):
        return get_youtube_channel_by_handle(value)

    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="Enter a valid YouTube channel URL, handle, or channel ID.",
    )


def serialize_channel(channel: Channel) -> dict:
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
    }


def list_channels(db: Session) -> list[dict]:
    channels = db.scalars(
        select(Channel).order_by(Channel.channel_name)
    ).all()

    return [serialize_channel(channel) for channel in channels]


def add_channel(db: Session, channel_input: str) -> dict:
    try:
        youtube_channel = fetch_youtube_channel(channel_input)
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

    existing = db.get(Channel, channel_id)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This channel has already been added.",
        )

    snippet = youtube_channel.get("snippet", {})
    statistics = youtube_channel.get("statistics", {})
    thumbnails = snippet.get("thumbnails", {})

    thumbnail = (
        thumbnails.get("high")
        or thumbnails.get("medium")
        or thumbnails.get("default")
        or {}
    )

    # Preserve the channel's canonical URL when the input is a handle or ID.
    custom_url = snippet.get("customUrl")
    if custom_url and custom_url.startswith("@"):
        channel_url = f"https://www.youtube.com/{custom_url}"
    else:
        channel_url = f"https://www.youtube.com/channel/{channel_id}"

    channel = Channel(
        channel_id=channel_id,
        channel_name=snippet.get("title", "Unknown channel"),
        channel_url=channel_url,
        profile_pic=thumbnail.get("url"),
        video_count=int(statistics.get("videoCount", 0)),
        total_views=int(statistics["viewCount"])
        if statistics.get("viewCount") is not None
        else None,
        sub_count=int(statistics.get("subscriberCount", 0)),
        date_created=datetime.now(timezone.utc).replace(tzinfo=None),
        is_bot=False,
    )

    try:
        db.add(channel)
        db.commit()
        db.refresh(channel)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This channel has already been added.",
        ) from exc

    return serialize_channel(channel)


def remove_channel(db: Session, channel_id: str) -> None:
    channel = db.get(Channel, channel_id)

    if channel is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Channel not found.",
        )

    try:
        db.delete(channel)
        db.commit()
    except Exception:
        db.rollback()
        raise