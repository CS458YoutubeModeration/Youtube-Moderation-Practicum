# app/services/ModLogService.py
from datetime import datetime, timezone
from collections import Counter
from typing import Any, Iterable

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import Account, Channel, Comment, ModLog, Video


COMMENT_FLAGGED = "comment_flagged"
COMMENT_UNFLAGGED = "comment_unflagged"
VIDEO_EXCLUDED = "video_excluded"
VIDEO_INCLUDED = "video_included"
MODERATOR_ADDED = "moderator_added"
MODERATOR_REMOVED = "moderator_removed"
CHANNEL_ADDED = "channel_added"
CHANNEL_REMOVED = "channel_removed"
COMMENT_REVIEWED = "comment_reviewed"
COMMENT_UNREVIEWED = "comment_unreviewed"
INVITATION_CREATED = "invitation_created"
INVITATION_REVOKED = "invitation_revoked"
API_KEY_SWITCHED = "api_key_switched"

LOG_ACTIONS = (
    COMMENT_FLAGGED,
    COMMENT_UNFLAGGED,
    VIDEO_EXCLUDED,
    VIDEO_INCLUDED,
    MODERATOR_ADDED,
    MODERATOR_REMOVED,
    CHANNEL_ADDED,
    CHANNEL_REMOVED,
    COMMENT_REVIEWED,
    COMMENT_UNREVIEWED,
    INVITATION_CREATED,
    INVITATION_REVOKED,
    API_KEY_SWITCHED,
)

SNIPPET_LENGTH = 200
MAX_COMMENT_SNIPPETS = 500


def log_action(
    db: Session,
    *,
    action: str,
    content: str,
    workspace_id: int,
    account_id: int | None = None,
    details: dict[str, Any] | None = None,
) -> ModLog:
    """
    Add a moderation log entry to the session.

    Does not commit: the caller's commit saves the change and its log
    entry together.
    """
    entry = ModLog(
        action=action,
        log_content=content,
        workspace_id=workspace_id,
        account_id=account_id,
        details=details,
        date_changed=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(entry)
    return entry


def _snippet(text: str | None) -> str:
    text = text or ""
    if len(text) <= SNIPPET_LENGTH:
        return text
    return text[:SNIPPET_LENGTH].rstrip() + "…"


def comment_summary(comment: Comment) -> dict[str, Any]:
    return {
        "id": comment.id,
        "video_id": comment.video_id,
        "author": comment.author_display_name,
        "text_snippet": _snippet(
            comment.text_original or comment.text_display
        ),
    }


def log_comment_flag_change(
    db: Session,
    *,
    workspace_id: int,
    account_id: int | None,
    flagged: bool,
    comments: Iterable[Comment],
) -> ModLog | None:
    comments = list(comments)

    if not comments:
        return None

    count = len(comments)
    verb = "Flagged" if flagged else "Unflagged"
    noun = "comment" if count == 1 else "comments"

    return log_action(
        db,
        action=COMMENT_FLAGGED if flagged else COMMENT_UNFLAGGED,
        content=f"{verb} {count} {noun}",
        workspace_id=workspace_id,
        account_id=account_id,
        details={
            "comment_ids": [comment.id for comment in comments],
            "comments": [
                comment_summary(comment)
                for comment in comments[:MAX_COMMENT_SNIPPETS]
            ],
            "truncated": count > MAX_COMMENT_SNIPPETS,
        },
    )


def log_comment_review_change(
    db: Session,
    *,
    workspace_id: int,
    account_id: int | None,
    reviewed: bool,
    comment: Comment,
) -> ModLog:
    """
    Log a comment being marked reviewed or unreviewed.

    Marking a comment reviewed also clears its flag, but that is part of
    the review and is not logged as a separate unflag.
    """
    return log_action(
        db,
        action=COMMENT_REVIEWED if reviewed else COMMENT_UNREVIEWED,
        content=(
            f'Marked 1 comment as {"reviewed" if reviewed else "unreviewed"}'
        ),
        workspace_id=workspace_id,
        account_id=account_id,
        details={
            "comment_ids": [comment.id],
            "comments": [comment_summary(comment)],
        },
    )


def _log_bulk_comment_change(
    db: Session,
    *,
    action: str,
    verb: str,
    workspace_id: int,
    account_id: int | None,
    comments: Iterable[Comment],
) -> ModLog | None:
    """Log a bulk comment change as the number of comments per video."""
    comments = list(comments)

    if not comments:
        return None

    counts = Counter(comment.video_id for comment in comments)

    titles = dict(
        db.execute(
            select(Video.id, Video.title).where(Video.id.in_(counts))
        ).all()
    )

    videos = sorted(
        (
            {
                "id": video_id,
                "title": titles.get(video_id),
                "comment_count": count,
            }
            for video_id, count in counts.items()
        ),
        key=lambda video: (-video["comment_count"], video["title"] or ""),
    )

    total = len(comments)
    noun = "comment" if total == 1 else "comments"
    video_noun = "video" if len(videos) == 1 else "videos"

    return log_action(
        db,
        action=action,
        content=(
            f"{verb} {total} {noun} across {len(videos)} {video_noun}"
        ),
        workspace_id=workspace_id,
        account_id=account_id,
        details={
            "bulk": True,
            "comment_ids": [comment.id for comment in comments],
            "videos": videos,
        },
    )


def log_bulk_comment_flag_change(
    db: Session,
    *,
    workspace_id: int,
    account_id: int | None,
    flagged: bool,
    comments: Iterable[Comment],
) -> ModLog | None:
    """Log a bulk flag/unflag as the number of comments changed per video."""
    return _log_bulk_comment_change(
        db,
        action=COMMENT_FLAGGED if flagged else COMMENT_UNFLAGGED,
        verb="Flagged" if flagged else "Unflagged",
        workspace_id=workspace_id,
        account_id=account_id,
        comments=comments,
    )


def log_bulk_comment_review_change(
    db: Session,
    *,
    workspace_id: int,
    account_id: int | None,
    reviewed: bool,
    comments: Iterable[Comment],
) -> ModLog | None:
    """Log a bulk review/unreview as the number of comments per video."""
    return _log_bulk_comment_change(
        db,
        action=COMMENT_REVIEWED if reviewed else COMMENT_UNREVIEWED,
        verb="Marked as reviewed" if reviewed else "Marked as unreviewed",
        workspace_id=workspace_id,
        account_id=account_id,
        comments=comments,
    )


def log_moderator_removed(
    db: Session,
    *,
    workspace_id: int,
    removed_by_account_id: int | None,
    removed_account_id: int,
    removed_username: str | None,
) -> ModLog:
    """
    Log a moderator being removed from a workspace.

    Not called yet: the app has no way to remove a moderator. Call this
    before committing when that feature is added.
    """
    return log_action(
        db,
        action=MODERATOR_REMOVED,
        content=(
            f'Removed moderator "{removed_username or removed_account_id}"'
        ),
        workspace_id=workspace_id,
        account_id=removed_by_account_id,
        details={
            "moderator": {
                "account_id": removed_account_id,
                "username": removed_username,
            },
        },
    )


def log_channel_change(
    db: Session,
    *,
    workspace_id: int,
    account_id: int | None,
    added: bool,
    channel_id: str,
    channel: Channel | None = None,
) -> ModLog:
    """Log a channel being added to or removed from a workspace."""
    channel = channel or db.get(Channel, channel_id)
    channel_name = channel.channel_name if channel else None

    return log_action(
        db,
        action=CHANNEL_ADDED if added else CHANNEL_REMOVED,
        content=(
            f'{"Added" if added else "Removed"} channel '
            f'"{channel_name or channel_id}"'
        ),
        workspace_id=workspace_id,
        account_id=account_id,
        details={
            "channel": {
                "id": channel_id,
                "name": channel_name,
                "url": channel.channel_url if channel else None,
            },
        },
    )


def list_logs(
    db: Session,
    workspace_id: int,
    action: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> dict[str, Any]:
    query = (
        select(ModLog, Account.username)
        .outerjoin(Account, Account.account_id == ModLog.account_id)
        .where(ModLog.workspace_id == workspace_id)
    )

    if action:
        query = query.where(ModLog.action == action)

    total = db.scalar(
        select(func.count()).select_from(query.order_by(None).subquery())
    ) or 0

    rows = db.execute(
        query
        .order_by(ModLog.date_changed.desc(), ModLog.log_id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    items = [
        {
            "log_id": log.log_id,
            "action": log.action,
            "log_content": log.log_content,
            "details": log.details,
            # Stored as naive UTC; mark it as UTC for the client.
            "date_changed": log.date_changed.replace(
                tzinfo=timezone.utc
            ).isoformat(),
            "account_username": username,
        }
        for log, username in rows
    ]

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size,
    }
