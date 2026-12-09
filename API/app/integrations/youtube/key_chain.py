# app/integrations/youtube/key_chain.py
"""Run YouTube API requests against an ordered list of API keys.

When a key runs out of daily quota, the request is retried with the next
key. Exhausted keys are remembered until YouTube resets quotas at midnight
Pacific time, so later requests skip them straight away.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import threading
from typing import Any, Callable

from googleapiclient.errors import HttpError

from app.integrations.youtube.client import get_youtube_client

try:
    from zoneinfo import ZoneInfo

    _PACIFIC = ZoneInfo("America/Los_Angeles")
except Exception:  # tz database not installed
    _PACIFIC = None

# Reasons YouTube gives when a key has used up its daily quota. Per-second
# rate limits are not included: they clear within moments.
_QUOTA_REASONS = (b"quotaExceeded", b"dailyLimitExceeded")


class QuotaExhaustedError(RuntimeError):
    """Every available API key is out of quota."""


@dataclass(frozen=True)
class ApiKeyCandidate:
    value: str
    # "workspace", "member" (a member's shared backup key), "server", or
    # "personal" (the requester's own key when they have not shared it)
    source: str
    account_id: int | None = None
    username: str | None = None

    @property
    def last4(self) -> str:
        return self.value[-4:]

    @property
    def label(self) -> str:
        """Describe the key without saying whose it is."""
        if self.source == "workspace":
            return "the workspace API key"
        if self.source == "server":
            return "the server default API key"
        return f"a backup API key ending in {self.last4}"


# Process memory: each API worker tracks this separately and it resets on
# restart, which only costs one failed request per key.
_exhausted_until: dict[str, datetime] = {}
_exhausted_lock = threading.Lock()


def _fingerprint(api_key: str) -> str:
    return hashlib.sha256(api_key.encode("utf-8")).hexdigest()


def next_quota_reset(now: datetime | None = None) -> datetime:
    """Return the next midnight Pacific time, in UTC."""
    now = now or datetime.now(timezone.utc)

    if _PACIFIC is not None:
        local = now.astimezone(_PACIFIC)
        midnight = (local + timedelta(days=1)).replace(
            hour=0, minute=0, second=0, microsecond=0
        )
        return midnight.astimezone(timezone.utc)

    # Without tz data, assume UTC-8. During daylight saving this resets an
    # hour late, which only delays reuse of the key.
    local = now.astimezone(timezone(timedelta(hours=-8)))
    midnight = (local + timedelta(days=1)).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    return midnight.astimezone(timezone.utc)


def mark_exhausted(api_key: str) -> None:
    with _exhausted_lock:
        _exhausted_until[_fingerprint(api_key)] = next_quota_reset()


def is_exhausted(api_key: str) -> bool:
    fingerprint = _fingerprint(api_key)
    with _exhausted_lock:
        until = _exhausted_until.get(fingerprint)
        if until is None:
            return False
        if until <= datetime.now(timezone.utc):
            del _exhausted_until[fingerprint]
            return False
        return True


def is_quota_error(exc: HttpError) -> bool:
    return exc.resp.status == 403 and any(
        reason in (exc.content or b"") for reason in _QUOTA_REASONS
    )


# Called with (previous, current) whenever the chain moves to another key.
# previous is None when the first keys were skipped because they were
# already known to be exhausted.
SwitchCallback = Callable[[ApiKeyCandidate | None, ApiKeyCandidate], None]


class YouTubeKeyChain:
    def __init__(
        self,
        candidates: list[ApiKeyCandidate],
        on_switch: SwitchCallback | None = None,
    ):
        # Drop duplicates (for example a member whose backup key is also
        # the workspace key) while keeping the order.
        seen: set[str] = set()
        self._candidates: list[ApiKeyCandidate] = []
        for candidate in candidates:
            if candidate.value and candidate.value not in seen:
                seen.add(candidate.value)
                self._candidates.append(candidate)

        self._on_switch = on_switch
        self._index = 0
        self._lock = threading.RLock()
        self._skip_exhausted(previous=None)

    @property
    def candidates(self) -> list[ApiKeyCandidate]:
        return list(self._candidates)

    @property
    def current(self) -> ApiKeyCandidate:
        with self._lock:
            if self._index >= len(self._candidates):
                raise QuotaExhaustedError(
                    "Every available YouTube API key has run out of quota "
                    "for today. Quotas reset at midnight Pacific time."
                )
            return self._candidates[self._index]

    def _skip_exhausted(self, previous: ApiKeyCandidate | None) -> None:
        start = self._index
        while (
            self._index < len(self._candidates)
            and is_exhausted(self._candidates[self._index].value)
        ):
            self._index += 1

        moved = self._index != start or previous is not None
        if (
            moved
            and self._on_switch is not None
            and self._index < len(self._candidates)
        ):
            self._on_switch(previous, self._candidates[self._index])

    def _advance_from(self, exhausted: ApiKeyCandidate) -> None:
        with self._lock:
            # Another request may already have moved on.
            if (
                self._index < len(self._candidates)
                and self._candidates[self._index] == exhausted
            ):
                self._index += 1
                self._skip_exhausted(previous=exhausted)

    def execute(self, build_request: Callable[[Any], Any]) -> dict:
        """Build and run a request, switching keys when quota runs out."""
        while True:
            candidate = self.current
            try:
                return build_request(
                    get_youtube_client(candidate.value)
                ).execute()
            except HttpError as exc:
                if not is_quota_error(exc):
                    raise
                mark_exhausted(candidate.value)
                self._advance_from(candidate)


def execute_request(
    api_key: "str | YouTubeKeyChain",
    build_request: Callable[[Any], Any],
) -> dict:
    """Run a request with a single key or with a key chain."""
    if isinstance(api_key, YouTubeKeyChain):
        return api_key.execute(build_request)
    return build_request(get_youtube_client(api_key)).execute()
