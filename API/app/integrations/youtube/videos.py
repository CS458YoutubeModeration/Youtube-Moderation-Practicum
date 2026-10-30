from app.integrations.youtube.client import get_youtube_client


def get_youtube_video(video_id: str) -> dict | None:
    response = (
        get_youtube_client()
        .videos()
        .list(
            part="snippet,statistics",
            id=video_id,
        )
        .execute()
    )

    items = response.get("items", [])
    return items[0] if items else None