# app/services/comment_service.py
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.db.models.comment import Comment


DATE_RANGES = {
    "day": 1,
    "week": 7,
    "month": 30,
    "year": 365,
}

CONTEXT_COMMENT_LIMIT = 50

def _build_comment_filters(
    model,
    channel_id=None,
    video_id=None,
    text=None,
    handle=None,
    exact_handle=False,
    author_channel_id=None,
    status="all",
    visibility="all",
    edited="all",
    min_likes=None,
    max_likes=None,
    date_range="any",
    collected_within="any",
    now=None,
):
    filters = []

    if channel_id:
        filters.append(model.channel_id == channel_id)

    if video_id:
        filters.append(model.video_id == video_id)

    if text:
        filters.append(
            or_(
                model.text_display.ilike(f"%{text}%"),
                model.text_original.ilike(f"%{text}%"),
            )
        )

    if author_channel_id:
        filters.append(
            model.author_channel_id == author_channel_id
        )

    if handle:
        normalized_handle = handle.lstrip("@")

        if exact_handle:
            filters.append(
                model.author_display_name == normalized_handle
            )
        else:
            filters.append(
                model.author_display_name.ilike(
                    f"%{normalized_handle}%"
                )
            )

    if status == "review":
        filters.append(model.is_reviewed.is_(True))
    elif status == "unreviewed":
        filters.append(model.is_reviewed.is_(False))

    if visibility == "visible":
        filters.append(model.is_hidden.is_(False))
    elif visibility == "hidden":
        filters.append(model.is_hidden.is_(True))

    if edited == "edited":
        filters.append(
            model.updated_at > model.published_at
        )
    elif edited == "notEdited":
        filters.append(
            or_(
                model.updated_at.is_(None),
                model.updated_at <= model.published_at,
            )
        )

    if min_likes is not None:
        filters.append(model.like_count >= min_likes)

    if max_likes is not None:
        filters.append(model.like_count <= max_likes)

    if now is None:
        now = datetime.now(timezone.utc)

    if date_range in DATE_RANGES:
        cutoff = now - timedelta(days=DATE_RANGES[date_range])
        filters.append(model.published_at >= cutoff)

    if collected_within in DATE_RANGES:
        cutoff = now - timedelta(days=DATE_RANGES[collected_within])
        filters.append(model.updated_at >= cutoff)

    return filters


def _comment_order():
    return (
        Comment.published_at.asc().nulls_last(),
        Comment.id.asc(),
    )


def _fetch_ancestors(
    db: Session,
    comment_ids: set[str],
) -> dict[str, Comment]:
    """
    Fetch every ancestor of the supplied comments.

    The returned dictionary is keyed by comment ID.
    """
    ancestors = {}
    frontier = set(comment_ids)

    while frontier:
        parent_ids = (
            db.query(Comment.parent_id)
            .filter(Comment.id.in_(frontier))
            .filter(Comment.parent_id.isnot(None))
            .distinct()
            .all()
        )

        parent_ids = {
            row[0]
            for row in parent_ids
        } - set(ancestors)

        if not parent_ids:
            break

        parents = (
            db.query(Comment)
            .filter(Comment.id.in_(parent_ids))
            .all()
        )

        for parent in parents:
            ancestors[parent.id] = parent

        frontier = {
            parent.id
            for parent in parents
        }

    return ancestors


def _fetch_descendants(
    db: Session,
    parent_ids: set[str],
    included: dict[str, Comment],
    context_limit: int = CONTEXT_COMMENT_LIMIT,
) -> None:
    """
    Fetch descendants in batches.

    The limit applies to newly included context comments. Comments already
    present in `included` do not consume the limit.
    """
    remaining = context_limit
    frontier = set(parent_ids)
    visited = set(included)

    while frontier and remaining > 0:
        children = (
            db.query(Comment)
            .filter(Comment.parent_id.in_(frontier))
            .order_by(*_comment_order())
            .all()
        )

        next_frontier = set()

        for child in children:
            if child.id in visited:
                continue

            if remaining <= 0:
                break

            visited.add(child.id)
            included[child.id] = child
            next_frontier.add(child.id)
            remaining -= 1

        frontier = next_frontier



def _fetch_matching_thread_replies(
    db: Session,
    matched_comments: list[Comment],
    included: dict[str, Comment],
    reply_limit: int = 15,
) -> None:
    """
    Include up to reply_limit direct replies for each matching top-level
    comment.

    Matching replies do not trigger reply loading because YouTube threads
    do not support replies beyond the top-level thread.
    """
    thread_ids = {
        comment.id
        for comment in matched_comments
        if comment.parent_id is None
    }

    if not thread_ids:
        return

    for thread_id in thread_ids:
        replies = (
            db.query(Comment)
            .filter(Comment.parent_id == thread_id)
            .order_by(*_comment_order())
            .limit(reply_limit)
            .all()
        )

        for reply in replies:
            included.setdefault(reply.id, reply)



def _build_effective_parent_ids(
    db: Session,
    included: dict[str, Comment],
) -> dict[str, str | None]:
    """
    Build parent IDs for the flat response.

    If an original parent is not included, walk upward until the closest
    included ancestor is found. If no included ancestor exists, use None.
    """
    effective_parent_ids = {}
    included_ids = set(included)

    for comment in included.values():
        parent_id = comment.parent_id
        visited = set()

        while parent_id is not None and parent_id not in included_ids:
            if parent_id in visited:
                parent_id = None
                break

            visited.add(parent_id)

            parent = db.get(Comment, parent_id)

            if parent is None:
                parent_id = None
                break

            parent_id = parent.parent_id

        effective_parent_ids[comment.id] = parent_id

    return effective_parent_ids


def _add_response_metadata(
    db: Session,
    included: dict[str, Comment],
    matched_ids: set[str],
    allow_reply_loading: bool = False,
) -> list[dict]:
    """
    Construct flat response items with request-specific metadata.

    reply_count is the number of direct replies not already included in
    this response. reply_page is zero because the initial response does
    not represent a page from the incremental-replies endpoint.
    """
    if not included:
        return []

    included_ids = set(included)

    child_counts = dict(
        db.query(
            Comment.parent_id,
            func.count(Comment.id),
        )
        .filter(Comment.parent_id.in_(included_ids))
        .group_by(Comment.parent_id)
        .all()
    )

    included_child_counts = {}

    for comment in included.values():
        if comment.parent_id in included_ids:
            included_child_counts[comment.parent_id] = (
                included_child_counts.get(comment.parent_id, 0) + 1
            )

    effective_parent_ids = _build_effective_parent_ids(
        db,
        included,
    )

    items = []

    for comment in included.values():
        total_direct_replies = child_counts.get(comment.id, 0)
        included_direct_replies = included_child_counts.get(
            comment.id,
            0,
        )

        items.append(
            {
                "id": comment.id,
                "video_id": comment.video_id,
                "channel_id": comment.channel_id,
                "parent_id": effective_parent_ids[comment.id],
                "author_display_name": comment.author_display_name,
                "author_profile_image_url": (
                    comment.author_profile_image_url
                ),
                "author_channel_url": comment.author_channel_url,
                "author_channel_id": comment.author_channel_id,
                "text_display": comment.text_display,
                "text_original": comment.text_original,
                "like_count": comment.like_count,
                "published_at": comment.published_at,
                "updated_at": comment.updated_at,
                "is_reviewed": comment.is_reviewed,
                "needs_review": comment.needs_review,
                "is_hidden": getattr(comment, "is_hidden", False),
                "is_matched": comment.id in matched_ids,
                "is_context": comment.id not in matched_ids,
                "reply_count": (
                    max(0, total_direct_replies - included_direct_replies)
                    if allow_reply_loading
                    else 0
                ),
                "reply_page": 0,
            }
        )

    return items


def get_comment_parents(
    db: Session,
    comment_ids: list[str],
) -> list[Comment]:
    """
    Return all ancestors of the specified comments.

    Does not include siblings or descendants.
    """
    if not comment_ids:
        return []

    return list(
        _fetch_ancestors(db, set(comment_ids)).values()
    )


def get_comment_replies(
    db: Session,
    comment_ids: list[str],
) -> list[Comment]:
    """
    Return all descendants of the specified comments.

    The returned comments are flat. The frontend assembles the hierarchy.
    """
    if not comment_ids:
        return []

    included = {}
    _fetch_descendants(
        db,
        set(comment_ids),
        included,
        context_limit=10**9,
    )

    return list(included.values())


def search_comments(
    db: Session,
    channel_id=None,
    video_id=None,
    text=None,
    handle=None,
    exact_handle=False,
    author_channel_id=None,
    status="all",
    visibility="all",
    edited="all",
    date_range="any",
    collected_within="any",
    min_likes=None,
    max_likes=None,
    sort="newest",
    page=1,
    page_size=50,
    show_replies=False,
    show_parents=False,
    show_all_context=False,
):
    now = datetime.now(timezone.utc)

    comment_filters = _build_comment_filters(
        Comment,
        channel_id=channel_id,
        video_id=video_id,
        text=text,
        handle=handle,
        exact_handle=exact_handle,
        author_channel_id=author_channel_id,
        status=status,
        visibility=visibility,
        edited=edited,
        min_likes=min_likes,
        max_likes=max_likes,
        date_range=date_range,
        collected_within=collected_within,
        now=now,
    )

    query = db.query(Comment).filter(*comment_filters)

    # Pagination and total always apply to matching comments only.
    total = query.count()

    if sort == "oldest":
        query = query.order_by(
            Comment.published_at.asc().nulls_last(),
            Comment.id.asc(),
        )
    elif sort == "mostLiked":
        query = query.order_by(
            Comment.like_count.desc(),
            Comment.published_at.desc().nulls_last(),
            Comment.id.asc(),
        )
    elif sort == "leastLiked":
        query = query.order_by(
            Comment.like_count.asc(),
            Comment.published_at.desc().nulls_last(),
            Comment.id.asc(),
        )
    elif sort == "recentlyCollected":
        query = query.order_by(
            Comment.updated_at.desc().nulls_last(),
            Comment.id.asc(),
        )
    else:
        query = query.order_by(
            Comment.published_at.desc().nulls_last(),
            Comment.id.asc(),
        )

    matched_comments = (
        query
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    matched_ids = {
        comment.id
        for comment in matched_comments
    }

    if not matched_comments:
        return {
            "items": [],
            "total": total,
            "page": page,
            "page_size": page_size,
        }

    included = {
        comment.id: comment
        for comment in matched_comments
    }

    ancestors = {}

    # Include ancestors without automatically loading their other replies.
    if show_parents:
        ancestors = _fetch_ancestors(db, matched_ids)
        included.update(ancestors)

    if show_replies:
        # Load replies only for matching top-level comments.
        _fetch_matching_thread_replies(
            db,
            matched_comments,
            included,
            reply_limit=15,
        )

    items = _add_response_metadata(
        db,
        included,
        matched_ids,
        allow_reply_loading=show_replies or show_all_context,
    )

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
    }
