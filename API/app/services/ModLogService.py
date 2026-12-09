# app/services/ModLogService.py
import copy
from datetime import datetime, timezone
from collections import Counter
from typing import Any, Iterable

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import (
    Account,
    Channel,
    Comment,
    ModLog,
    Video,
    WorkspaceMember,
)


COMMENT_FLAGGED = "comment_flagged"
COMMENT_UNFLAGGED = "comment_unflagged"
VIDEO_EXCLUDED = "video_excluded"
VIDEO_INCLUDED = "video_included"
MODERATOR_ADDED = "moderator_added"
MODERATOR_REMOVED = "moderator_removed"
MODERATOR_LEFT = "moderator_left"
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
    MODERATOR_LEFT,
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
    revoked_invitation_ids: list[int] | None = None,
) -> ModLog:
    """
    Log a moderator being removed from a workspace.

    Call before committing, so the removal and its log entry are saved
    together.
    """
    revoked_invitation_ids = revoked_invitation_ids or []
    content = f'Removed moderator "{removed_username or removed_account_id}"'
    if revoked_invitation_ids:
        count = len(revoked_invitation_ids)
        content += (
            f" and revoked {count} pending invitation"
            f"{'' if count == 1 else 's'} they created"
        )

    return log_action(
        db,
        action=MODERATOR_REMOVED,
        content=content + ".",
        workspace_id=workspace_id,
        account_id=removed_by_account_id,
        details={
            "moderator": {
                "account_id": removed_account_id,
                "username": removed_username,
            },
            "revoked_invitation_ids": revoked_invitation_ids,
        },
    )


def log_moderator_left(
    db: Session,
    *,
    workspace_id: int,
    account_id: int,
    username: str | None,
    left_at: datetime,
    revoked_invitation_ids: list[int] | None = None,
) -> ModLog:
    """
    Log a moderator leaving a workspace by their own choice.

    Call before committing, so leaving and its log entry are saved
    together.
    """
    revoked_invitation_ids = revoked_invitation_ids or []
    left_at_text = left_at.astimezone(timezone.utc).strftime(
        "%Y-%m-%d %H:%M:%S UTC"
    )
    content = (
        f'Moderator "{username or account_id}" left the workspace at '
        f"{left_at_text}"
    )
    if revoked_invitation_ids:
        count = len(revoked_invitation_ids)
        content += (
            f"; {count} pending invitation{'' if count == 1 else 's'} "
            f"they created {'was' if count == 1 else 'were'} revoked"
        )

    return log_action(
        db,
        action=MODERATOR_LEFT,
        content=content + ".",
        workspace_id=workspace_id,
        # "By" is the moderator who left.
        account_id=account_id,
        details={
            "moderator": {
                "account_id": account_id,
                "username": username,
            },
            "left_at": left_at.isoformat(),
            "revoked_invitation_ids": revoked_invitation_ids,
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


# Actions whose stored text or details include an account's username.
_ACTIONS_WITH_USERNAMES = (
    MODERATOR_ADDED,
    MODERATOR_REMOVED,
    MODERATOR_LEFT,
    INVITATION_CREATED,
    INVITATION_REVOKED,
)


def _rename_in_details(value: Any, account_id: int, new_username: str) -> bool:
    """Set "username" on every nested object that belongs to account_id.

    Returns whether anything changed. Edits value in place.
    """
    changed = False

    if isinstance(value, dict):
        if (
            value.get("account_id") == account_id
            and "username" in value
            and value["username"] != new_username
        ):
            value["username"] = new_username
            changed = True
        for child in value.values():
            changed = _rename_in_details(child, account_id, new_username) or changed

    elif isinstance(value, list):
        for child in value:
            changed = _rename_in_details(child, account_id, new_username) or changed

    return changed


def _rename_in_content(
    content: str,
    details: dict,
    account_id: int,
    old_username: str,
    new_username: str,
) -> str:
    """Replace the account's name in the places the log text puts it.

    Only the exact phrases these entries are written with are replaced,
    and only for roles the details say belong to this account, so another
    name that happens to contain the old one is left alone.
    """
    def role_is(key: str) -> bool:
        entry = details.get(key)
        return isinstance(entry, dict) and entry.get("account_id") == account_id

    if role_is("moderator"):
        for word in ("moderator", "Moderator"):
            content = content.replace(
                f'{word} "{old_username}"',
                f'{word} "{new_username}"',
            )
    if role_is("invited_by"):
        content = content.replace(
            f"created by {old_username} at",
            f"created by {new_username} at",
        ).replace(
            f"(invited by {old_username})",
            f"(invited by {new_username})",
        )
    return content


def rename_account_in_logs(
    db: Session,
    account_id: int,
    old_username: str,
    new_username: str,
) -> int:
    """Show an account's new username in past moderation log entries.

    Only workspaces the account is still an active member of are updated;
    entries in workspaces it has left keep the name it had then. Does not
    add a log entry and does not commit. Returns the number of entries
    changed.
    """
    workspace_ids = select(WorkspaceMember.workspace_id).where(
        WorkspaceMember.account_id == account_id,
        WorkspaceMember.status == "active",
    )

    logs = db.scalars(
        select(ModLog).where(
            ModLog.workspace_id.in_(workspace_ids),
            ModLog.action.in_(_ACTIONS_WITH_USERNAMES),
            ModLog.details.is_not(None),
        )
    ).all()

    changed_count = 0
    for log in logs:
        # Copy so SQLAlchemy sees a new value for the JSON column.
        details = copy.deepcopy(log.details)
        if not isinstance(details, dict):
            continue

        details_changed = _rename_in_details(details, account_id, new_username)
        content = _rename_in_content(
            log.log_content or "",
            details,
            account_id,
            old_username,
            new_username,
        )
        content_changed = content != (log.log_content or "")

        if details_changed:
            log.details = details
        if content_changed:
            log.log_content = content
        if details_changed or content_changed:
            changed_count += 1

    return changed_count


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
