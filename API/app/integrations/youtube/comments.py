# app/integrations/youtube/comments.py
from app.integrations.youtube.key_chain import YouTubeKeyChain, execute_request

ApiKey = str | YouTubeKeyChain


def get_youtube_comments(
    api_key: ApiKey,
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

    return execute_request(
        api_key,
        lambda client: client.commentThreads().list(**params),
    )


def get_youtube_replies(
    api_key: ApiKey,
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

    return execute_request(
        api_key,
        lambda client: client.comments().list(**params),
    )