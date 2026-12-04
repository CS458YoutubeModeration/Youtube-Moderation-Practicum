from functools import lru_cache

from googleapiclient.discovery import build


@lru_cache(maxsize=32)
def get_youtube_client(api_key: str):
    if not api_key:
        raise RuntimeError("A YouTube API key is required")

    return build(
        "youtube",
        "v3",
        developerKey=api_key,
        cache_discovery=False,
    )
