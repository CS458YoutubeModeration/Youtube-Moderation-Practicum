from functools import lru_cache

from googleapiclient.discovery import build

from app.core.config import settings


@lru_cache(maxsize=1)
def get_youtube_client():
    if not settings.youtube_api_key:
        raise RuntimeError("YOUTUBE_API_KEY is not configured")

    return build(
        "youtube",
        "v3",
        developerKey=settings.youtube_api_key,
        cache_discovery=False,
    )