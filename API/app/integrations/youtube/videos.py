# app/integrations/youtube/videos.py
from app.integrations.youtube.key_chain import YouTubeKeyChain, execute_request

ApiKey = str | YouTubeKeyChain


VIDEO_PARTS = "snippet,statistics,contentDetails"


def get_youtube_channel_uploads(
    api_key: ApiKey,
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

    return execute_request(
        api_key,
        lambda client: client.playlistItems().list(**params),
    )


def get_youtube_videos(api_key: ApiKey, video_ids: list[str]) -> list[dict]:
    if not video_ids:
        return []

    videos = []

    for start in range(0, len(video_ids), 50):
        batch = video_ids[start:start + 50]

        response = execute_request(
            api_key,
            lambda client, ids=",".join(batch): client.videos().list(
                part=VIDEO_PARTS,
                id=ids,
            ),
        )

        videos.extend(response.get("items", []))

    return videos