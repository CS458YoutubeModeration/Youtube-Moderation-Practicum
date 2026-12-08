from app.integrations.youtube.key_chain import YouTubeKeyChain, execute_request

ApiKey = str | YouTubeKeyChain


CHANNEL_PARTS = "snippet,statistics,contentDetails"


def get_youtube_channel(api_key: ApiKey, channel_id: str) -> dict | None:
    response = execute_request(
        api_key,
        lambda client: client.channels().list(
            part=CHANNEL_PARTS,
            id=channel_id,
        ),
    )

    items = response.get("items", [])
    return items[0] if items else None


def get_youtube_channel_by_handle(api_key: ApiKey, handle: str) -> dict | None:
    response = execute_request(
        api_key,
        lambda client: client.channels().list(
            part=CHANNEL_PARTS,
            forHandle=handle.lstrip("@"),
        ),
    )

    items = response.get("items", [])
    return items[0] if items else None


def get_youtube_channel_by_username(api_key: ApiKey, username: str) -> dict | None:
    response = execute_request(
        api_key,
        lambda client: client.channels().list(
            part=CHANNEL_PARTS,
            forUsername=username,
        ),
    )

    items = response.get("items", [])
    return items[0] if items else None