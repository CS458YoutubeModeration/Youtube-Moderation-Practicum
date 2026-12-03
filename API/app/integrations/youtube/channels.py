from app.integrations.youtube.client import get_youtube_client


CHANNEL_PARTS = "snippet,statistics,contentDetails"


def get_youtube_channel(api_key: str, channel_id: str) -> dict | None:
    response = (
        get_youtube_client(api_key)
        .channels()
        .list(
            part=CHANNEL_PARTS,
            id=channel_id,
        )
        .execute()
    )

    items = response.get("items", [])
    return items[0] if items else None


def get_youtube_channel_by_handle(api_key: str, handle: str) -> dict | None:
    response = (
        get_youtube_client(api_key)
        .channels()
        .list(
            part=CHANNEL_PARTS,
            forHandle=handle.lstrip("@"),
        )
        .execute()
    )

    items = response.get("items", [])
    return items[0] if items else None


def get_youtube_channel_by_username(api_key: str, username: str) -> dict | None:
    response = (
        get_youtube_client(api_key)
        .channels()
        .list(
            part=CHANNEL_PARTS,
            forUsername=username,
        )
        .execute()
    )

    items = response.get("items", [])
    return items[0] if items else None