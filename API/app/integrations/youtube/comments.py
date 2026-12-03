# app/integrations/youtube/comments.py
from app.integrations.youtube.client import get_youtube_client


def get_youtube_comments(
    api_key: str,
    video_id: str,
    page_token: str | None = None,
    max_results: int = 100,
) -> dict:
    params = {
        "part": "snippet,replies",
        "videoId": video_id,
        "maxResults": max_results,
        "textFormat": "plainText",
        "order": "time",
    }

    if page_token:
        params["pageToken"] = page_token

    return (
        get_youtube_client(api_key)
        .commentThreads()
        .list(**params)
        .execute()
    )


def get_youtube_replies(
    api_key: str,
    parent_id: str,
    page_token: str | None = None,
    max_results: int = 100,
) -> dict:
    params = {
        "part": "snippet",
        "parentId": parent_id,
        "maxResults": max_results,
        "textFormat": "plainText",
    }

    if page_token:
        params["pageToken"] = page_token

    return (
        get_youtube_client(api_key)
        .comments()
        .list(**params)
        .execute()
    )