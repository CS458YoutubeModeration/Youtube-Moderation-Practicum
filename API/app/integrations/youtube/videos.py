# app/integrations/youtube/videos.py
from app.integrations.youtube.client import get_youtube_client


VIDEO_PARTS = "snippet,statistics,contentDetails"


def get_youtube_channel_uploads(
    api_key: str,
    uploads_playlist_id: str,
    page_token: str | None = None,
    max_results: int = 50,
) -> dict:
    params = {
        "part": "contentDetails,snippet",
        "playlistId": uploads_playlist_id,
        "maxResults": max_results,
    }

    if page_token:
        params["pageToken"] = page_token

    return (
        get_youtube_client(api_key)
        .playlistItems()
        .list(**params)
        .execute()
    )


def get_youtube_videos(api_key: str, video_ids: list[str]) -> list[dict]:
    if not video_ids:
        return []

    client = get_youtube_client(api_key)
    videos = []

    for start in range(0, len(video_ids), 50):
        batch = video_ids[start:start + 50]

        response = (
            client.videos()
            .list(
                part=VIDEO_PARTS,
                id=",".join(batch),
            )
            .execute()
        )

        videos.extend(response.get("items", []))

    return videos