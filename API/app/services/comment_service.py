# app/services/comment_service.py
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_
from sqlalchemy.orm import Session, aliased

from app.db.models.comment import Comment
from app.db.models.video import Video
from app.db.models.workspace_comment_state import WorkspaceCommentState


DATE_RANGES = {
    "day": 1,
    "week": 7,
    "month": 30,
    "year": 365,
}

CONTEXT_COMMENT_LIMIT = 50
INITIAL_REPLY_LIMIT = 15


def _split_filter_terms(value: str | None) -> list[str]:
    """Split comma-separated filter values into non-empty terms."""
    if not value:
        return []

    return [
        term.strip()
        for term in value.split(",")
        if term.strip()
    ]


def _has_filter_terms(value: str | None) -> bool:
    return any(
        term.strip()
        for term in (value or "").split(",")
    )


def _append_term_filter(
    filters: list,
    conditions: list,
    operator: str,
) -> None:
    """
    Add a group of term conditions.

    AND: every condition must match.
    OR: at least one condition must match.
    NOT: none of the conditions may match.
    """
    if not conditions:
        return

    if operator == "AND":
        filters.extend(conditions)
    elif operator == "NOT":
        filters.append(~or_(*conditions))
    else:
        filters.append(or_(*conditions))


def _build_comment_filters(
    model,
    is_reviewed,
    needs_review,
    is_hidden,
    channel_id=None,
    video_id=None,
    text=None,
    text_operator="OR",
    text_case_sensitive=False,
    handle=None,
    handle_operator="OR",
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
    """Build filters using canonical comment fields and workspace state."""
    filters = []

    # ID fields use OR semantics within each field.
    channel_ids = _split_filter_terms(channel_id)
    if channel_ids:
        filters.append(model.channel_id.in_(channel_ids))

    video_ids = _split_filter_terms(video_id)
    if video_ids:
        filters.append(model.video_id.in_(video_ids))

    author_channel_ids = _split_filter_terms(author_channel_id)
    if author_channel_ids:
        filters.append(
            model.author_channel_id.in_(author_channel_ids)
        )

    # Comment text supports AND, OR, and NOT.
    # Match case determines whether LIKE or ILIKE is used.
    text_terms = _split_filter_terms(text)

    text_conditions = []

    for term in text_terms:
        display_text = func.coalesce(model.text_display, "")
        original_text = func.coalesce(model.text_original, "")

        if text_case_sensitive:
            text_conditions.append(
                or_(
                    display_text.like(f"%{term}%"),
                    original_text.like(f"%{term}%"),
                )
            )
        else:
            text_conditions.append(
                or_(
                    display_text.ilike(f"%{term}%"),
                    original_text.ilike(f"%{term}%"),
                )
            )

    _append_term_filter(
        filters,
        text_conditions,
        text_operator,
    )

    # Author handles support AND, OR, and NOT.
    handle_terms = [
        term.lstrip("@")
        for term in _split_filter_terms(handle)
    ]

    if exact_handle:
        handle_conditions = [
            func.coalesce(model.author_display_name, "") == term
            for term in handle_terms
        ]
    else:
        handle_conditions = [
            func.coalesce(
                model.author_display_name,
                "",
            ).ilike(f"%{term}%")
            for term in handle_terms
        ]

    _append_term_filter(
        filters,
        handle_conditions,
        "OR" if exact_handle else handle_operator,
    )

    if status == "review":
        filters.append(is_reviewed.is_(True))
    elif status == "unreviewed":
        filters.append(is_reviewed.is_(False))
    elif status == "flagged":
        filters.append(needs_review.is_(True))
    elif status == "unflagged":
        filters.append(needs_review.is_(False))

    if visibility == "visible":
        filters.append(is_hidden.is_(False))
    elif visibility == "hidden":
        filters.append(is_hidden.is_(True))

    if edited == "edited":
        filters.append(model.updated_at > model.published_at)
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


def _accessible_comment_query(
    db: Session,
    accessible_channel_ids: list[str],
):
    """Return a Comment query restricted to channels accessible in the workspace."""
    if not accessible_channel_ids:
        return db.query(Comment).filter(False)

    return (
        db.query(Comment)
        .join(Video, Video.id == Comment.video_id)
        .filter(Video.channel_id.in_(accessible_channel_ids))
    )


def _comment_order():
    return (
        Comment.published_at.asc().nulls_last(),
        Comment.id.asc(),
    )


def _fetch_ancestors(
    db: Session,
    comment_ids: set[str],
    accessible_channel_ids: list[str],
) -> dict[str, Comment]:
    """Fetch every accessible ancestor of the supplied comments."""
    ancestors = {}
    frontier = set(comment_ids)

    while frontier:
        parent_ids = (
            db.query(Comment.parent_id)
            .join(Video, Video.id == Comment.video_id)
            .filter(
                Comment.id.in_(frontier),
                Comment.parent_id.isnot(None),
                Video.channel_id.in_(accessible_channel_ids),
            )
            .distinct()
            .all()
        )

        parent_ids = {
            row[0] for row in parent_ids
        } - set(ancestors)

        if not parent_ids:
            break

        parents = (
            _accessible_comment_query(db, accessible_channel_ids)
            .filter(Comment.id.in_(parent_ids))
            .all()
        )

        for parent in parents:
            ancestors[parent.id] = parent

        frontier = {parent.id for parent in parents}

    return ancestors


def _fetch_descendants(
    db: Session,
    parent_ids: set[str],
    included: dict[str, Comment],
    accessible_channel_ids: list[str],
    context_limit: int = CONTEXT_COMMENT_LIMIT,
) -> None:
    """
    Fetch accessible descendants in batches.

    The limit applies only to newly included context comments.
    """
    remaining = context_limit
    frontier = set(parent_ids)
    visited = set(included)

    while frontier and remaining > 0:
        children = (
            _accessible_comment_query(db, accessible_channel_ids)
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
    accessible_channel_ids: list[str],
    reply_limit: int = INITIAL_REPLY_LIMIT,
) -> None:
    """Include up to reply_limit direct replies for each matching top-level comment."""
    thread_ids = {
        comment.id
        for comment in matched_comments
        if comment.parent_id is None
    }

    if not thread_ids:
        return

    for thread_id in thread_ids:
        replies = (
            _accessible_comment_query(db, accessible_channel_ids)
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
    accessible_channel_ids: list[str],
) -> dict[str, str | None]:
    """
    Build parent IDs for the flat response.

    If a comment's immediate parent is not included, walk upward until
    the closest included ancestor is found.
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

            parent = (
                _accessible_comment_query(db, accessible_channel_ids)
                .filter(Comment.id == parent_id)
                .first()
            )

            if parent is None:
                parent_id = None
                break

            parent_id = parent.parent_id

        effective_parent_ids[comment.id] = parent_id

    return effective_parent_ids


def _get_workspace_states(
    db: Session,
    comment_ids: set[str],
    workspace_id: int,
) -> dict[str, WorkspaceCommentState]:
    """Load workspace-specific moderation state for a set of comments."""
    if not comment_ids:
        return {}

    states = (
        db.query(WorkspaceCommentState)
        .filter(
            WorkspaceCommentState.workspace_id == workspace_id,
            WorkspaceCommentState.comment_id.in_(comment_ids),
        )
        .all()
    )

    return {
        state.comment_id: state
        for state in states
    }


def _add_response_metadata(
    db: Session,
    included: dict[str, Comment],
    matched_ids: set[str],
    workspace_id: int,
    accessible_channel_ids: list[str],
    allow_reply_loading: bool = False,
) -> list[dict]:
    """Construct flat response items with workspace-specific moderation metadata."""
    if not included:
        return []

    included_ids = set(included)

    child_counts = dict(
        db.query(
            Comment.parent_id,
            func.count(Comment.id),
        )
        .join(Video, Video.id == Comment.video_id)
        .filter(
            Comment.parent_id.in_(included_ids),
            Video.channel_id.in_(accessible_channel_ids),
        )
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
        accessible_channel_ids,
    )

    states = _get_workspace_states(
        db,
        included_ids,
        workspace_id,
    )

    items = []

    for comment in included.values():
        state = states.get(comment.id)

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
                "is_reviewed": state.is_reviewed if state else False,
                "needs_review": state.needs_review if state else False,
                "is_hidden": state.is_hidden if state else False,
                "is_matched": comment.id in matched_ids,
                "is_context": comment.id not in matched_ids,
                "reply_count": (
                    max(
                        0,
                        total_direct_replies - included_direct_replies,
                    )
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
    workspace_id: int,
    accessible_channel_ids: list[str],
) -> list[dict]:
    """Return all accessible ancestors of the specified comments."""
    if not comment_ids or not accessible_channel_ids:
        return []

    ancestors = _fetch_ancestors(
        db,
        set(comment_ids),
        accessible_channel_ids,
    )

    return _add_response_metadata(
        db,
        ancestors,
        matched_ids=set(),
        workspace_id=workspace_id,
        accessible_channel_ids=accessible_channel_ids,
    )


def get_comment_replies(
    db: Session,
    comment_ids: list[str],
    workspace_id: int,
    accessible_channel_ids: list[str],
) -> list[dict]:
    """Return all accessible descendants of the specified comments."""
    if not comment_ids or not accessible_channel_ids:
        return []

    included = {}

    _fetch_descendants(
        db,
        set(comment_ids),
        included,
        accessible_channel_ids,
        context_limit=10**9,
    )

    return _add_response_metadata(
        db,
        included,
        matched_ids=set(),
        workspace_id=workspace_id,
        accessible_channel_ids=accessible_channel_ids,
    )


def search_comments(
    db: Session,
    workspace_id: int,
    accessible_channel_ids: list[str],
    channel_id=None,
    video_id=None,
    text=None,
    text_operator="OR",
    text_case_sensitive=False,
    handle=None,
    handle_operator="OR",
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

    if not accessible_channel_ids:
        return {
            "items": [],
            "total": 0,
            "page": page,
            "page_size": page_size,
        }

    state = aliased(WorkspaceCommentState)

    is_reviewed = func.coalesce(state.is_reviewed, False)
    needs_review = func.coalesce(state.needs_review, False)
    is_hidden = func.coalesce(state.is_hidden, False)

    comment_filters = _build_comment_filters(
        Comment,
        is_reviewed=is_reviewed,
        needs_review=needs_review,
        is_hidden=is_hidden,
        channel_id=channel_id,
        video_id=video_id,
        text=text,
        text_operator=text_operator,
        text_case_sensitive=text_case_sensitive,
        handle=handle,
        handle_operator=handle_operator,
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

    query = (
        db.query(Comment, state)
        .join(Video, Video.id == Comment.video_id)
        .outerjoin(
            state,
            (state.comment_id == Comment.id)
            & (state.workspace_id == workspace_id),
        )
        .filter(
            Video.channel_id.in_(accessible_channel_ids),
            *comment_filters,
        )
    )

    # Pagination and total apply only to matching comments.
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

    matched_rows = (
        query
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    matched_comments = [
        comment
        for comment, _state in matched_rows
    ]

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

    # Show all context includes ancestors and descendants.
    if show_all_context:
        ancestors = _fetch_ancestors(
            db,
            matched_ids,
            accessible_channel_ids,
        )
        included.update(ancestors)

        _fetch_descendants(
            db,
            matched_ids,
            included,
            accessible_channel_ids,
            context_limit=CONTEXT_COMMENT_LIMIT,
        )

    else:
        if show_parents:
            ancestors = _fetch_ancestors(
                db,
                matched_ids,
                accessible_channel_ids,
            )
            included.update(ancestors)

        if show_replies:
            _fetch_matching_thread_replies(
                db,
                matched_comments,
                included,
                accessible_channel_ids,
                reply_limit=INITIAL_REPLY_LIMIT,
            )

    items = _add_response_metadata(
        db,
        included,
        matched_ids,
        workspace_id=workspace_id,
        accessible_channel_ids=accessible_channel_ids,
        allow_reply_loading=show_replies or show_all_context,
    )

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
    }