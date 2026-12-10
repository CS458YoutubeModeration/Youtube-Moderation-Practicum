# app/services/comment_service.py
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, or_, and_, not_
from sqlalchemy.orm import Session, aliased

from app.db.models.comment import Comment
from app.db.models.account import Account
from app.db.models.channel import Channel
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
    base_query,
    included: dict,
    matched_ids: set,
    comment_filters: list,
    include_context: bool = False,
    reply_limit: int = INITIAL_REPLY_LIMIT,
):
    """
    Fetch nonmatching contextual replies for included top-level comments.

    Matching replies are already included in full by search_comments().
    Context replies fill the remaining initial reply allowance.
    """
    if not include_context:
        return

    thread_ids = {
        comment.id
        for comment in included.values()
        if comment.parent_id is None
    }

    if not thread_ids:
        return

    for thread_id in thread_ids:
        thread_query = base_query.filter(
            Comment.parent_id == thread_id
        )

        matched_reply_count = (
            thread_query
            .filter(*comment_filters)
            .count()
        )

        context_limit = max(
            0,
            reply_limit - matched_reply_count,
        )

        if context_limit == 0:
            continue

        existing_ids = set(included)

        context_query = thread_query.filter(
            ~Comment.id.in_(existing_ids)
        )

        if comment_filters:
            context_query = context_query.filter(
                not_(and_(*comment_filters))
            )
        else:
            continue

        context_rows = (
            context_query
            .order_by(
                Comment.published_at.desc().nulls_last(),
                Comment.id.asc(),
            )
            .limit(context_limit)
            .all()
        )

        for reply, _state in context_rows:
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
    reviewer_ids = {
        state.reviewer_account_id
        for state in states.values()
        if state.reviewer_account_id is not None
    }
    reviewer_names = dict(
        db.query(Account.account_id, Account.username)
        .filter(Account.account_id.in_(reviewer_ids))
        .all()
    ) if reviewer_ids else {}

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
                "reviewer_account_id": state.reviewer_account_id if state else None,
                "reviewer_username": reviewer_names.get(state.reviewer_account_id) if state else None,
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
    if not accessible_channel_ids:
        return {
            "items": [],
            "total": 0,
            "page": page,
            "page_size": page_size,
        }

    base_query, comment_filters = _build_comment_query(
        db,
        workspace_id,
        accessible_channel_ids,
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
    )

    # Apply filters. Pagination and total apply only to matching comments.
    query = base_query.filter(*comment_filters)

    if sort == "oldest":
        order_by = (
            Comment.published_at.asc().nulls_last(),
            Comment.id.asc(),
        )
    elif sort == "mostLiked":
        order_by = (
            Comment.like_count.desc(),
            Comment.published_at.desc().nulls_last(),
            Comment.id.asc(),
        )
    elif sort == "leastLiked":
        order_by = (
            Comment.like_count.asc(),
            Comment.published_at.desc().nulls_last(),
            Comment.id.asc(),
        )
    elif sort == "recentlyCollected":
        order_by = (
            Comment.updated_at.desc().nulls_last(),
            Comment.id.asc(),
        )
    else:
        order_by = (
            Comment.published_at.desc().nulls_last(),
            Comment.id.asc(),
        )

    if show_replies:
        # Only top-level comments participate in pagination.
        parent_query = (
            query
            .filter(Comment.parent_id.is_(None))
        )

        total = parent_query.count()

        parent_rows = (
            parent_query
            .order_by(*order_by)
            .offset((page - 1) * page_size)
            .all()
        )

        matched_rows = []
        included = {}
        matched_ids = set()
        displayed_count = 0

        for parent, state in parent_rows:
            # Include the parent.
            matched_rows.append((parent, state))
            included[parent.id] = parent
            matched_ids.add(parent.id)
            displayed_count += 1

            # Include every matching direct reply to this parent.
            reply_rows = (
                query
                .filter(Comment.parent_id == parent.id)
                .order_by(*order_by)
                .all()
            )

            for reply, reply_state in reply_rows:
                matched_rows.append((reply, reply_state))
                included[reply.id] = reply
                matched_ids.add(reply.id)

            displayed_count += len(reply_rows)

            # Stop once this parent and its replies fill the page.
            if displayed_count >= page_size:
                break

        matched_comments = [
            comment for comment, _state in matched_rows
        ]

    else:
        total = query.count()

        matched_rows = (
            query
            .order_by(*order_by)
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )

        matched_comments = [
            comment for comment, _state in matched_rows
        ]
        matched_ids = {
            comment.id for comment in matched_comments
        }

    if not matched_comments:
        return {
            "items": [],
            "total": total,
            "page": page,
            "page_size": page_size,
        }

    if not show_replies:
        included = {comment.id: comment for comment in matched_comments}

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

        if show_replies and show_parents:
            _fetch_matching_thread_replies(
                base_query=base_query,
                included=included,
                matched_ids=matched_ids,
                comment_filters=comment_filters,
                include_context=True,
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


def _bulk_filter_value(
    filters: dict[str, Any],
    *keys: str,
    default=None,
):
    """Read a filter value, supporting frontend camelCase and API snake_case."""
    for key in keys:
        if key in filters:
            value = filters[key]

            if isinstance(value, list):
                return ",".join(str(item) for item in value)

            return value

    return default


def _build_bulk_comment_query(
    db: Session,
    workspace_id: int,
    accessible_channel_ids: list[str],
    filters: dict[str, Any],
):
    """Build an unpaginated query using the Comments page filter semantics."""
    state = aliased(WorkspaceCommentState)

    is_reviewed = func.coalesce(state.is_reviewed, False)
    needs_review = func.coalesce(state.needs_review, False)
    is_hidden = func.coalesce(state.is_hidden, False)

    comment_filters = _build_comment_filters(
        Comment,
        is_reviewed=is_reviewed,
        needs_review=needs_review,
        is_hidden=is_hidden,
        channel_id=_bulk_filter_value(filters, "channel_id"),
        video_id=_bulk_filter_value(filters, "video_id"),
        text=_bulk_filter_value(filters, "text"),
        text_operator=_bulk_filter_value(
            filters,
            "text_operator",
            "textOperator",
            default="OR",
        ),
        text_case_sensitive=_bulk_filter_value(
            filters,
            "text_case_sensitive",
            "textCaseSensitive",
            default=False,
        ),
        handle=_bulk_filter_value(filters, "handle"),
        handle_operator=_bulk_filter_value(
            filters,
            "handle_operator",
            "handleOperator",
            default="OR",
        ),
        exact_handle=_bulk_filter_value(
            filters,
            "exact_handle",
            "exactHandle",
            default=False,
        ),
        author_channel_id=_bulk_filter_value(
            filters,
            "author_channel_id",
        ),
        status=_bulk_filter_value(
            filters,
            "status",
            default="all",
        ),
        visibility=_bulk_filter_value(
            filters,
            "visibility",
            default="all",
        ),
        edited=_bulk_filter_value(
            filters,
            "edited",
            default="all",
        ),
        date_range=_bulk_filter_value(
            filters,
            "date_range",
            "dateRange",
            default="any",
        ),
        collected_within=_bulk_filter_value(
            filters,
            "collected_within",
            "collectedWithin",
            default="any",
        ),
        min_likes=_bulk_optional_int(
            _bulk_filter_value(filters, "min_likes", "minLikes")
        ),
        max_likes=_bulk_optional_int(
            _bulk_filter_value(filters, "max_likes", "maxLikes")
        ),
    )

    return (
        db.query(Comment)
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


def _build_bulk_video_query(
    db: Session,
    accessible_channel_ids: list[str],
    filters: dict[str, Any],
    channel_id: str | None = None,
):
    """Select every video matching the Video Management page filters."""
    from sqlalchemy import or_

    conditions = []

    requested_channel = channel_id or _bulk_filter_value(
        filters,
        "channel_id",
        "channelId",
        "ch",
    )

    channel_ids = _split_filter_terms(requested_channel)

    if channel_ids:
        conditions.append(Video.channel_id.in_(channel_ids))

    title_terms = _split_filter_terms(
        _bulk_filter_value(filters, "title", "q")
    )

    title_operator = _bulk_filter_value(
        filters,
        "title_operator",
        "titleOperator",
        default="OR",
    )

    title_case_sensitive = _bulk_filter_value(
        filters,
        "title_case_sensitive",
        "titleCaseSensitive",
        default=False,
    )

    title_conditions = []

    for term in title_terms:
        if title_case_sensitive:
            title_conditions.append(
                func.coalesce(Video.title, "").like(f"%{term}%")
            )
        else:
            title_conditions.append(
                func.coalesce(Video.title, "").ilike(f"%{term}%")
            )

    _append_term_filter(
        conditions,
        title_conditions,
        title_operator,
    )

    visibility = _bulk_filter_value(
        filters,
        "visibility",
        default="all",
    )

    if visibility != "all":
        conditions.append(Video.privacy_status == visibility)

    excluded = _bulk_filter_value(
        filters,
        "excluded",
        default="all",
    )

    if excluded in ("excluded", True):
        conditions.append(Video.is_excluded.is_(True))
    elif excluded in ("included", False):
        conditions.append(Video.is_excluded.is_(False))

    return (
        db.query(Video.id)
        .filter(
            Video.channel_id.in_(accessible_channel_ids),
            *conditions,
        )
    )


def bulk_flag_comments(
    db: Session,
    workspace_id: int,
    accessible_channel_ids: list[str],
    flagged: bool,
    scope: str,
    filters: dict[str, Any],
    include_parent_context: bool = False,
    include_reply_context: bool = False,
    channel_id: str | None = None,
    can_flag_channel=None,
) -> dict:
    """
    Flag or unflag all comments matching the requested scope.

    Pagination is intentionally not applied. Context comments are included
    only for the comments scope.
    """
    if not accessible_channel_ids:
        return {
            "matched_count": 0,
            "context_count": 0,
            "updated_count": 0,
            "already_in_requested_state": 0,
        }

    if scope == "comments":
        matched_comments = (
            _build_bulk_comment_query(
                db,
                workspace_id,
                accessible_channel_ids,
                filters,
            )
            .all()
        )

    elif scope == "videos":
        matching_video_ids = {
            row[0]
            for row in _build_bulk_video_query(
                db,
                accessible_channel_ids,
                filters,
                channel_id,
            ).all()
        }

        if not matching_video_ids:
            matched_comments = []
        else:
            matched_comments = (
                _accessible_comment_query(
                    db,
                    accessible_channel_ids,
                )
                .filter(Comment.video_id.in_(matching_video_ids))
                .all()
            )

    else:
        raise ValueError(f"Unsupported bulk flag scope: {scope}")

    matched_ids = {
        comment.id
        for comment in matched_comments
    }

    included = {
        comment.id: comment
        for comment in matched_comments
    }

    if scope == "comments":
        if include_parent_context and matched_ids:
            included.update(
                _fetch_ancestors(
                    db,
                    matched_ids,
                    accessible_channel_ids,
                )
            )

        if include_reply_context and matched_ids:
            _fetch_descendants(
                db,
                matched_ids,
                included,
                accessible_channel_ids,
                context_limit=10**9,
            )

    target_ids = set(included)
    if can_flag_channel is not None and any(
        not can_flag_channel(included[comment_id].channel_id)
        for comment_id in target_ids
    ):
        raise PermissionError(
            "You do not have permission to flag comments on every matched channel."
        )
    context_count = len(target_ids - matched_ids)

    updated_count = 0
    already_in_requested_state = 0
    changed_comments: list[Comment] = []

    # Process in batches to avoid excessively large IN clauses.
    target_id_list = list(target_ids)
    batch_size = 500

    for start in range(0, len(target_id_list), batch_size):
        batch_ids = target_id_list[start:start + batch_size]

        existing_states = (
            db.query(WorkspaceCommentState)
            .filter(
                WorkspaceCommentState.workspace_id == workspace_id,
                WorkspaceCommentState.comment_id.in_(batch_ids),
            )
            .all()
        )

        states_by_comment_id = {
            state.comment_id: state
            for state in existing_states
        }

        for comment_id in batch_ids:
            state = states_by_comment_id.get(comment_id)

            if state is None:
                # A missing state represents an unflagged comment.
                if flagged:
                    db.add(
                        WorkspaceCommentState(
                            workspace_id=workspace_id,
                            comment_id=comment_id,
                            needs_review=True,
                        )
                    )
                    updated_count += 1
                    changed_comments.append(included[comment_id])
                else:
                    already_in_requested_state += 1

                continue

            changed = state.needs_review != flagged

            if flagged and (
                state.is_reviewed
                or state.reviewed_at is not None
                or state.reviewer_account_id is not None
            ):
                state.is_reviewed = False
                state.reviewed_at = None
                state.reviewer_account_id = None
                changed = True

            state.needs_review = flagged

            if changed:
                updated_count += 1
                changed_comments.append(included[comment_id])
            else:
                already_in_requested_state += 1

    return {
        "matched_count": len(matched_ids),
        "context_count": context_count,
        "updated_count": updated_count,
        "already_in_requested_state": already_in_requested_state,
        # Internal: used by the router for the moderation log.
        "changed_comments": changed_comments,
    }


def _bulk_optional_int(value):
    if value is None or value == "":
        return None

    return int(value)


def _build_comment_query(
    db: Session,
    workspace_id: int,
    accessible_channel_ids: list[str],
    **filter_options,
):
    state = aliased(WorkspaceCommentState)

    is_reviewed = func.coalesce(state.is_reviewed, False)
    needs_review = func.coalesce(state.needs_review, False)
    is_hidden = func.coalesce(state.is_hidden, False)

    comment_filters = _build_comment_filters(
        Comment,
        is_reviewed=is_reviewed,
        needs_review=needs_review,
        is_hidden=is_hidden,
        now=datetime.now(timezone.utc),
        **filter_options,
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
        )
    )

    return query, comment_filters


def get_comment_replies(
    db: Session,
    workspace_id: int,
    accessible_channel_ids: list[str],
    comment_id: str,
    page_size: int = 15,
    exclude_ids: list[str] | None = None,
    **filter_options,
):
    if not accessible_channel_ids:
        return {
            "rows": [],
            "total": 0,
            "remaining": 0,
        }

    base_query, comment_filters = _build_comment_query(
        db,
        workspace_id,
        accessible_channel_ids,
        **filter_options,
    )

    base_query = base_query.filter(
        Comment.parent_id == comment_id,
    )

    matched_query = base_query.filter(*comment_filters)

    if comment_filters:
        context_query = base_query.filter(
            not_(and_(*comment_filters))
        )
    else:
        context_query = base_query.filter(False)

    matched_count = matched_query.count()
    context_count = context_query.count()

    exclude_ids = exclude_ids or []

    # Subsequent request: retrieve additional contextual replies only.
    if exclude_ids:
        available_context_query = context_query.filter(
            ~Comment.id.in_(exclude_ids)
        )

        available_count = available_context_query.count()

        rows = (
            available_context_query
            .order_by(
                Comment.published_at.desc().nulls_last(),
                Comment.id.asc(),
            )
            .limit(page_size)
            .all()
        )

        return {
            "rows": [
                (comment, state, False)
                for comment, state in rows
            ],
            "total": matched_count + context_count,
            "remaining": max(0, available_count - len(rows)),
        }

    # Initial request: include every matching reply.
    matched_rows = (
        matched_query
        .order_by(
            Comment.published_at.desc().nulls_last(),
            Comment.id.asc(),
        )
        .all()
    )

    # Fill the initial batch with contextual replies.
    context_limit = max(
        0,
        page_size - len(matched_rows),
    )

    context_rows = (
        context_query
        .order_by(
            Comment.published_at.desc().nulls_last(),
            Comment.id.asc(),
        )
        .limit(context_limit)
        .all()
    )

    rows = [
        (comment, state, True)
        for comment, state in matched_rows
    ]

    rows.extend(
        (comment, state, False)
        for comment, state in context_rows
    )

    # Interleave matched and contextual replies newest-first.
    rows.sort(
        key=lambda row: (
            row[0].published_at.timestamp()
            if row[0].published_at is not None
            else float("-inf")
        ),
        reverse=True,
    )

    return {
        "rows": rows,
        "total": matched_count + context_count,
        "remaining": max(
            0,
            context_count - len(context_rows),
        ),
    }


def _serialize_commenter(row, include_total_likes: bool = False) -> dict:
    commenter = {
        "author_channel_id": row.author_channel_id,
        "author_display_name": row.author_display_name,
        "author_profile_image_url": row.author_profile_image_url,
        "comment_count": row.comment_count,
    }
    if include_total_likes:
        commenter["total_like_count"] = row.total_like_count or 0
    return commenter


def get_top_commenters(
    db: Session,
    accessible_channel_ids: list[str],
    limit: int = 3,
) -> dict:
    """
    Return the most active and most-liked commenters across the workspace
    and per channel.

    Comments are attributed to channels through their video. A channel's
    own comments on its videos are not counted.
    """
    if not accessible_channel_ids:
        return {
            "workspace": [],
            "top_liked_workspace": [],
            "channels": [],
        }

    channels = (
        db.query(Channel)
        .filter(Channel.channel_id.in_(accessible_channel_ids))
        .order_by(Channel.channel_name.asc())
        .all()
    )

    comment_count = func.count(Comment.id)
    display_name = func.max(Comment.author_display_name)
    profile_image = func.max(Comment.author_profile_image_url)

    base_filters = (
        Video.channel_id.in_(accessible_channel_ids),
        Comment.author_channel_id.isnot(None),
        Comment.author_channel_id != Video.channel_id,
    )

    workspace_rows = (
        db.query(
            Comment.author_channel_id.label("author_channel_id"),
            display_name.label("author_display_name"),
            profile_image.label("author_profile_image_url"),
            comment_count.label("comment_count"),
        )
        .select_from(Comment)
        .join(Video, Video.id == Comment.video_id)
        .filter(*base_filters)
        .group_by(Comment.author_channel_id)
        .order_by(comment_count.desc(), display_name.asc())
        .limit(limit)
        .all()
    )

    total_likes = func.coalesce(func.sum(Comment.like_count), 0)
    top_liked_workspace_rows = (
        db.query(
            Comment.author_channel_id.label("author_channel_id"),
            display_name.label("author_display_name"),
            profile_image.label("author_profile_image_url"),
            comment_count.label("comment_count"),
            total_likes.label("total_like_count"),
        )
        .select_from(Comment)
        .join(Video, Video.id == Comment.video_id)
        .filter(*base_filters)
        .group_by(Comment.author_channel_id)
        .having(total_likes > 0)
        .order_by(total_likes.desc(), display_name.asc())
        .limit(limit)
        .all()
    )

    ranked = (
        db.query(
            Video.channel_id.label("channel_id"),
            Comment.author_channel_id.label("author_channel_id"),
            display_name.label("author_display_name"),
            profile_image.label("author_profile_image_url"),
            comment_count.label("comment_count"),
            func.row_number().over(
                partition_by=Video.channel_id,
                order_by=(comment_count.desc(), display_name.asc()),
            ).label("rank"),
        )
        .select_from(Comment)
        .join(Video, Video.id == Comment.video_id)
        .filter(*base_filters)
        .group_by(Video.channel_id, Comment.author_channel_id)
        .subquery()
    )

    channel_rows = (
        db.query(ranked)
        .filter(ranked.c.rank <= limit)
        .order_by(ranked.c.channel_id, ranked.c.rank)
        .all()
    )

    ranked_by_likes = (
        db.query(
            Video.channel_id.label("channel_id"),
            Comment.author_channel_id.label("author_channel_id"),
            display_name.label("author_display_name"),
            profile_image.label("author_profile_image_url"),
            comment_count.label("comment_count"),
            total_likes.label("total_like_count"),
            func.row_number().over(
                partition_by=Video.channel_id,
                order_by=(total_likes.desc(), display_name.asc()),
            ).label("rank"),
        )
        .select_from(Comment)
        .join(Video, Video.id == Comment.video_id)
        .filter(*base_filters)
        .group_by(Video.channel_id, Comment.author_channel_id)
        .having(total_likes > 0)
        .subquery()
    )

    channel_like_rows = (
        db.query(ranked_by_likes)
        .filter(ranked_by_likes.c.rank <= limit)
        .order_by(ranked_by_likes.c.channel_id, ranked_by_likes.c.rank)
        .all()
    )

    by_channel: dict[str, list[dict]] = {}
    for row in channel_rows:
        by_channel.setdefault(row.channel_id, []).append(
            _serialize_commenter(row)
        )

    liked_by_channel: dict[str, list[dict]] = {}
    for row in channel_like_rows:
        liked_by_channel.setdefault(row.channel_id, []).append(
            _serialize_commenter(row, include_total_likes=True)
        )

    return {
        "workspace": [_serialize_commenter(row) for row in workspace_rows],
        "top_liked_workspace": [
            _serialize_commenter(row, include_total_likes=True)
            for row in top_liked_workspace_rows
        ],
        "channels": [
            {
                "channel_id": channel.channel_id,
                "channel_name": channel.channel_name,
                "profile_pic": channel.profile_pic,
                "top_commenters": by_channel.get(channel.channel_id, []),
                "top_liked_commenters": liked_by_channel.get(
                    channel.channel_id,
                    [],
                ),
            }
            for channel in channels
        ],
    }


SELECTED_STATUS_PERMISSIONS = {
    "flag": "mark_comments_flagged",
    "unflag": "mark_comments_flagged",
    "review": "mark_comments_reviewed",
    "unreview": "mark_comments_reviewed",
}


def update_selected_comment_status(
    db: Session,
    workspace_id: int,
    accessible_channel_ids: list[str],
    comment_ids: list[str],
    action: str,
    reviewer_account_id: int,
    can_update_channel=None,
) -> dict:
    """
    Flag, unflag, review or unreview a specific set of comments.

    Mirrors the single-comment endpoints: flagging clears the reviewed
    state, and reviewing clears the flag.
    """
    if action not in SELECTED_STATUS_PERMISSIONS:
        raise ValueError(f"Unsupported comment status action: {action}")

    requested_ids = list(dict.fromkeys(comment_ids))

    comments = (
        _accessible_comment_query(db, accessible_channel_ids)
        .filter(Comment.id.in_(requested_ids))
        .all()
    )
    comments_by_id = {comment.id: comment for comment in comments}

    if len(comments_by_id) != len(requested_ids):
        raise LookupError("One or more comments were not found.")

    if can_update_channel is not None and any(
        not can_update_channel(comment.channel_id)
        for comment in comments
    ):
        raise PermissionError(
            "You do not have permission to update comments on every "
            "selected channel."
        )

    states = {
        state.comment_id: state
        for state in (
            db.query(WorkspaceCommentState)
            .filter(
                WorkspaceCommentState.workspace_id == workspace_id,
                WorkspaceCommentState.comment_id.in_(requested_ids),
            )
            .all()
        )
    }

    now = datetime.now(timezone.utc)
    changed_comments: list[Comment] = []
    results = []

    for comment_id in requested_ids:
        state = states.get(comment_id)

        if state is None:
            state = WorkspaceCommentState(
                workspace_id=workspace_id,
                comment_id=comment_id,
                needs_review=False,
                is_reviewed=False,
            )
            db.add(state)

        was_flagged = bool(state.needs_review)
        was_reviewed = bool(state.is_reviewed)

        if action in ("flag", "unflag"):
            flagged = action == "flag"
            changed = was_flagged != flagged
            state.needs_review = flagged

            if flagged:
                state.is_reviewed = False
                state.reviewer_account_id = None
                state.reviewed_at = None
        else:
            reviewed = action == "review"
            changed = was_reviewed != reviewed
            state.is_reviewed = reviewed
            state.reviewer_account_id = (
                reviewer_account_id if reviewed else None
            )
            state.reviewed_at = now if reviewed else None

            if reviewed:
                state.needs_review = False

        if changed:
            changed_comments.append(comments_by_id[comment_id])

        results.append({
            "id": comment_id,
            "needs_review": bool(state.needs_review),
            "is_reviewed": bool(state.is_reviewed),
            "reviewer_account_id": state.reviewer_account_id,
        })

    reviewer_ids = {
        item["reviewer_account_id"]
        for item in results
        if item["reviewer_account_id"] is not None
    }
    reviewer_names = dict(
        db.query(Account.account_id, Account.username)
        .filter(Account.account_id.in_(reviewer_ids))
        .all()
    ) if reviewer_ids else {}

    for item in results:
        item["reviewer_username"] = reviewer_names.get(
            item["reviewer_account_id"]
        )

    return {
        "action": action,
        "updated_count": len(changed_comments),
        "already_in_requested_state": (
            len(requested_ids) - len(changed_comments)
        ),
        "comments": results,
        # Internal: used by the router for the moderation log.
        "changed_comments": changed_comments,
    }
