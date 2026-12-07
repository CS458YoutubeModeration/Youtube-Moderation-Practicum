// src/pages/Comments.jsx
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useNotification } from "../hooks/useNotification";
import { useWorkspace } from "../contexts/WorkspaceContext";
import MultiValueInput from "../components/filters/MultiValueInput";
import FilterToggle from "../components/filters/FilterToggle";
import { useManagementFilters } from "../hooks/useManagementFilters";
import FlagResultsModal from "../components/modals/FlagResultsModal";
import ConfirmationModal from "../components/modals/ConfirmationModal";

import CommentList from "../components/comments/CommentList";
import CommentStatusCursor from "../components/comments/CommentStatusCursor";
import "../styles/ManagementPage.css";
import "../styles/ManagementFilters.css";

import {
    getComments,
    getComment,
    getCommentReplies,
    markCommentReviewed,
    flagComment,
    bulkFlagComments,
    updateSelectedCommentStatus,
} from "../api/comments";

const SELECTION_ACTIONS = {
    flag: { label: "Flag", past: "flagged" },
    unflag: { label: "Unflag", past: "unflagged" },
    review: { label: "Mark reviewed", past: "marked as reviewed" },
    unreview: { label: "Mark unreviewed", past: "marked as unreviewed" },
};

const DEFAULT_FILTERS = {
    channel_id: [],
    video_id: [],
    author_channel_id: [],
    text: [],
    textOperator: "OR",
    textCaseSensitive: false,
    handle: [],
    handleOperator: "OR",
    exactHandle: false,
    sort: "newest",
    status: "all",
    dateRange: "any",
    minLikes: "",
    maxLikes: "",
    showReplies: false,
    showParents: false,
    edited: "all",
    visibility: "all",
    collectedWithin: "any",
};

function getInitialFilters(searchParams) {
    return {
        ...DEFAULT_FILTERS,
        channel_id: (searchParams.get("channel_id") ?? "").split(",").filter(Boolean),
        video_id: (searchParams.get("video_id") ?? "").split(",").filter(Boolean),
        author_channel_id: (searchParams.get("author_channel_id") ?? "").split(",").filter(Boolean),
        text: (searchParams.get("text") ?? "").split(",").filter(Boolean),
        textOperator: searchParams.get("text_operator") ?? "OR",
        textCaseSensitive: searchParams.get("text_case_sensitive") === "true",
        handle: (searchParams.get("handle") ?? "").split(",").filter(Boolean),
        handleOperator: searchParams.get("handle_operator") ?? "OR",
        exactHandle: searchParams.get("exact_handle") === "true",
        sort: searchParams.get("sort") ?? "newest",
        status: searchParams.get("status") ?? "all",
        dateRange: searchParams.get("date_range") ?? "any",
        minLikes: searchParams.get("min_likes") ?? "",
        maxLikes: searchParams.get("max_likes") ?? "",
        showReplies: searchParams.get("show_replies") === "true",
        showParents:
            searchParams.get("show_replies") === "true" ||
            searchParams.get("show_parents") === "true",
        edited: searchParams.get("edited") ?? "all",
        visibility: searchParams.get("visibility") ?? "all",
        collectedWithin:
            searchParams.get("collected_within") ?? "any",
    };
}

function Comments() {
    const { notify } = useNotification();
    const { activeWorkspaceId } = useWorkspace();
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();
    const collectionStatus = searchParams.get("collection_status");
    const unscannedEstimate = searchParams.get("unscanned_estimate");
    const selectedVideoId = searchParams.get("video_id");
    const [flagResultsOpen, setFlagResultsOpen] = useState(false);

    const initialFilters = getInitialFilters(searchParams);

    const {
        draftFilters,
        appliedFilters,
        updateFilter,
        applyFilters,
        clearFilters: resetFilterState,
        isDirty,
    } = useManagementFilters(DEFAULT_FILTERS, initialFilters);

    const updateDraftFilter = useCallback((name, value) => {
        updateFilter(name, value);
    }, [updateFilter]);

    const handleApplyFilters = useCallback(() => {
        applyFilters();
        setPage(1);
    }, [applyFilters]);

    const clearFilters = useCallback(() => {
        resetFilterState();
        setPage(1);
    }, [resetFilterState]);

    const [isBulkFlagging, setIsBulkFlagging] = useState(false);
    const [bulkFlagUpdate, setBulkFlagUpdate] = useState(null);


    const handleFlagResults = async ({
        action,
        includeParents,
        includeReplies,
    }) => {
        try {
            setIsBulkFlagging(true);

            const flagged = action === "flag";

            const response = await runStatusSave(() =>
                bulkFlagComments({
                    workspaceId: activeWorkspaceId,
                    scope: "comments",
                    flagged,
                    filters: appliedFilters,
                    includeParents,
                    includeReplies,
                })
            );

            setResult((previous) => ({
                ...previous,
                items: previous.items.map((comment) => {
                    if (
                        !shouldUpdateBulkFlag(
                            comment,
                            includeParents,
                            includeReplies
                        )
                    ) {
                        return comment;
                    }

                    return {
                        ...comment,
                        needs_review: flagged,
                        needsReview: flagged,
                    };
                }),
            }));

            setBulkFlagUpdate({
                flagged,
                includeParents,
                includeReplies,
                revision: Date.now(),
            });

            notify(
                `${response.updated_count} comments ${flagged ? "flagged" : "unflagged"}.`
            );

            setFlagResultsOpen(false);
        } catch (error) {
            console.error("Bulk comment flag operation failed:", error);
            notify("Unable to update comment flags.");
        } finally {
            setIsBulkFlagging(false);
        }
    };


    const [reviewConfirmation, setReviewConfirmation] = useState(null);
    const [skipFlaggedReviewConfirmation, setSkipFlaggedReviewConfirmation] =
        useState(false);

    const [advancedOpen, setAdvancedOpen] = useState(false);

    const [pageSize, setPageSize] = useState(24);
    const [page, setPage] = useState(1);

    const [result, setResult] = useState({
        items: [],
        total: 0,
        page: 1,
        page_size: 24,
    });
    const [commentStatusUpdate, setCommentStatusUpdate] = useState(null);
    const [pendingStatusSaves, setPendingStatusSaves] = useState(0);

    useEffect(() => {
        if (!commentStatusUpdate) return undefined;

        const revision = commentStatusUpdate.revision;
        const timeoutId = window.setTimeout(() => {
            setCommentStatusUpdate((current) =>
                current?.revision === revision ? null : current
            );
        }, 0);

        return () => window.clearTimeout(timeoutId);
    }, [commentStatusUpdate]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const resultsHeadingRef = useRef(null);

    const handleContextFilterChange = useCallback(
        (name, checked) => {
            if (name === "showReplies") {
                updateFilter("showReplies", checked);

                // Showing replies requires their parent comments.
                updateFilter("showParents", checked || draftFilters.showParents);
            } else if (name === "showParents") {
                updateFilter("showParents", checked);
            }

            setPage(1);
        },
        [updateFilter, draftFilters.showParents]
    );

    const scrollToResults = () => {
        resultsHeadingRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
        });
    };

    function shouldUpdateBulkFlag(comment, includeParents, includeReplies) {
        if (comment.is_matched) {
            return true;
        }

        if (!comment.is_context) {
            return false;
        }

        // Contextual comments with a parent_id are replies.
        if (comment.parent_id) {
            return includeReplies;
        }

        // Contextual comments without a parent_id are parent comments.
        return includeParents;
    }

    // Fetch matching comments and their requested context.
    useEffect(() => {
        const params = {
            page,
            page_size: pageSize,

            channel_id: appliedFilters.channel_id.join(","),
            video_id: appliedFilters.video_id.join(","),
            author_channel_id: appliedFilters.author_channel_id.join(","),

            text: appliedFilters.text.join(","),
            text_operator: appliedFilters.textOperator,
            text_case_sensitive: appliedFilters.textCaseSensitive,

            handle: appliedFilters.handle.join(","),
            handle_operator: appliedFilters.handleOperator,
            exact_handle: appliedFilters.exactHandle,

            sort: appliedFilters.sort,
            status: appliedFilters.status,

            date_range: appliedFilters.dateRange,
            min_likes: appliedFilters.minLikes,
            max_likes: appliedFilters.maxLikes,

            edited: appliedFilters.edited,
            visibility: appliedFilters.visibility,
            collected_within: appliedFilters.collectedWithin,

            show_replies: appliedFilters.showReplies,
            show_parents: appliedFilters.showParents,
        };

        for (const [key, value] of Object.entries(params)) {
            if (
                value === "" ||
                value === "all" ||
                value === "any" ||
                value == null
            ) {
                delete params[key];
            }
        }

        if (collectionStatus === "unscanned") {
            setResult({
                items: [],
                total: 0,
                page: 1,
                page_size: pageSize,
            });
            setLoading(false);
            setError(null);
            return undefined;
        }

        let cancelled = false;

        async function fetchComments() {
            if (!activeWorkspaceId) {
                setResult({
                    items: [],
                    total: 0,
                    page: 1,
                    page_size: pageSize,
                });
                setLoading(false);
                setError(null);
                return;
            }

            setLoading(true);
            setError(null);

            try {
                const data = await getComments(params, activeWorkspaceId);

                if (!cancelled) {
                    setResult({
                        ...data,
                        items: data.items ?? [],
                        total: data.total ?? 0,
                        page: data.page ?? page,
                        page_size: data.page_size ?? pageSize,
                    });
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err.response?.data?.detail ??
                        err.message ??
                        "Failed to load comments."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        fetchComments();

        return () => {
            cancelled = true;
        };
    }, [appliedFilters, page, pageSize, activeWorkspaceId, collectionStatus]);

    // Keep shareable URL parameters synchronized with filters.
    useEffect(() => {
        const params = new URLSearchParams();

        const stringFilters = [
            "sort",
            "status",
            "dateRange",
            "minLikes",
            "maxLikes",
            "edited",
            "visibility",
            "collectedWithin",
        ];

        const urlNames = {
            dateRange: "date_range",
            minLikes: "min_likes",
            maxLikes: "max_likes",
            collectedWithin: "collected_within",
        };

        for (const key of stringFilters) {
            const value = appliedFilters[key];

            if (
                value !== "" &&
                value !== "all" &&
                value !== "any" &&
                value != null
            ) {
                params.set(urlNames[key] ?? key, value);
            }
        }

        for (const key of ["channel_id", "video_id", "author_channel_id"]) {
            if (appliedFilters[key].length) {
                params.set(key, appliedFilters[key].join(","));
            }
        }

        if (appliedFilters.text.length) {
            params.set("text", appliedFilters.text.join(","));
            params.set("text_operator", appliedFilters.textOperator);
        }

        if (appliedFilters.textCaseSensitive) {
            params.set("text_case_sensitive", "true");
        }

        if (appliedFilters.handle.length) {
            params.set("handle", appliedFilters.handle.join(","));
            params.set("handle_operator", appliedFilters.handleOperator);
        }

        if (appliedFilters.exactHandle) {
            params.set("exact_handle", "true");
        }

        if (appliedFilters.showReplies) {
            params.set("show_replies", "true");
        }

        if (appliedFilters.showParents) {
            params.set("show_parents", "true");
        }

        if (collectionStatus === "unscanned") {
            params.set("collection_status", "unscanned");
            if (unscannedEstimate != null) {
                params.set("unscanned_estimate", unscannedEstimate);
            }
        }

        setSearchParams(params, { replace: true });
    }, [
        appliedFilters,
        collectionStatus,
        unscannedEstimate,
        setSearchParams,
    ]);

    const totalPages = Math.max(
        1,
        Math.ceil(result.total / pageSize)
    );

    // Update a comment in the current flat result set.
    const updateResultComment = useCallback(
        (updatedComment) => {
            setResult((previous) => ({
                ...previous,
                items: previous.items.map((item) =>
                    item.id === updatedComment.id
                        ? {
                            ...item,
                            ...updatedComment,

                            // Preserve thread metadata. Review and flag
                            // operations should not modify these values.
                            reply_count: item.reply_count,
                            parent_id: item.parent_id,
                            is_matched: item.is_matched,
                            is_context: item.is_context,
                        }
                        : item
                ),
            }));
        },
        []
    );

    // Tell comment threads about status changes. Accepts one comment or
    // a list, so a whole selection can be updated at once.
    const publishCommentStatusUpdate = useCallback((comments) => {
        const list = Array.isArray(comments) ? comments : [comments];
        const byId = {};

        for (const comment of list) {
            byId[comment.id] = {
                is_reviewed:
                    comment.is_reviewed ?? comment.isReviewed ?? false,
                needs_review:
                    comment.needs_review ?? comment.needsReview ?? false,
            };

            // Keep "Reviewed By" in sync when the reviewer is known.
            if ("reviewer_account_id" in comment) {
                byId[comment.id].reviewer_account_id =
                    comment.reviewer_account_id;
                byId[comment.id].reviewer_username =
                    comment.reviewer_username ?? null;
            }
        }

        setCommentStatusUpdate({
            byId,
            revision: Date.now(),
        });
    }, []);

    // Selected comments (by ID) for flag/review actions.
    const [selectedIds, setSelectedIds] = useState(() => new Set());
    const [isUpdatingSelection, setIsUpdatingSelection] = useState(false);

    useEffect(() => {
        setSelectedIds(new Set());
    }, [page, pageSize, appliedFilters, activeWorkspaceId]);

    const handleToggleSelected = useCallback((comment, checked) => {
        setSelectedIds((current) => {
            const next = new Set(current);

            if (checked) {
                next.add(comment.id);
            } else {
                next.delete(comment.id);
            }

            return next;
        });
    }, []);

    const handleSelectPage = () => {
        setSelectedIds(new Set(result.items.map((comment) => comment.id)));
    };

    const handleSelectionAction = async (action) => {
        const commentIds = Array.from(selectedIds);

        if (commentIds.length === 0 || isUpdatingSelection) return;

        setIsUpdatingSelection(true);

        try {
            const response = await runStatusSave(() =>
                updateSelectedCommentStatus(
                    activeWorkspaceId,
                    commentIds,
                    action
                )
            );

            for (const updated of response.comments) {
                updateResultComment(updated);
            }
            publishCommentStatusUpdate(response.comments);

            const count = response.updated_count;
            notify(
                `${count} ${count === 1 ? "comment" : "comments"} ${SELECTION_ACTIONS[action].past}.`,
                "success",
                3000
            );

            setSelectedIds(new Set());
        } catch (err) {
            console.error("Failed to update selected comments:", err);
            notify(
                err.response?.data?.detail ??
                    "Failed to update the selected comments.",
                "error",
                4000
            );
        } finally {
            setIsUpdatingSelection(false);
        }
    };

    const runStatusSave = useCallback(async (save) => {
        setPendingStatusSaves((count) => count + 1);

        try {
            return await save();
        } finally {
            setPendingStatusSaves((count) => Math.max(0, count - 1));
        }
    }, []);

    const saveCommentReviewed = async (comment, reviewed) => {
        const previousStatus = {
            id: comment.id,
            is_reviewed: comment.is_reviewed ?? comment.isReviewed ?? false,
            needs_review: comment.needs_review ?? comment.needsReview ?? false,
        };
        const optimisticComment = {
            ...comment,
            is_reviewed: reviewed,
            isReviewed: reviewed,
            ...(reviewed
                ? { needs_review: false, needsReview: false }
                : {}),
        };

        // Update the visible result list before the request reaches the API.
        updateResultComment(optimisticComment);
        publishCommentStatusUpdate(optimisticComment);

        try {
            const updatedComment = await runStatusSave(() =>
                markCommentReviewed(
                    comment.id,
                    reviewed,
                    activeWorkspaceId
                )
            );

            notify(
                `Comment ${reviewed
                    ? "marked as reviewed"
                    : "marked as unreviewed"
                }.`,
                "success",
                2000
            );

            updateResultComment(updatedComment);
            publishCommentStatusUpdate(updatedComment);
            return updatedComment;
        } catch (err) {
            console.error(
                "Failed to update comment review status:",
                err
            );

            updateResultComment(previousStatus);
            publishCommentStatusUpdate(previousStatus);
            setError("Failed to update comment review status.");
            notify("Failed to update comment review status.", "error", 3000);
            throw err;
        }
    };

    const handleToggleReviewed = (comment, reviewed) => {
        const isFlagged =
            comment.needs_review ??
            comment.needsReview ??
            false;

        if (
            reviewed &&
            isFlagged &&
            !skipFlaggedReviewConfirmation
        ) {
            setReviewConfirmation({ comment, reviewed });
            // The confirmation may still be cancelled, so do not update yet.
            return null;
        }

        return saveCommentReviewed(comment, reviewed);
    };

    const handleToggleFlag = (comment, flagged) => {
        const previousStatus = {
            id: comment.id,
            is_reviewed: comment.is_reviewed ?? comment.isReviewed ?? false,
            needs_review: comment.needs_review ?? comment.needsReview ?? false,
        };
        const optimisticComment = {
            ...comment,
            needs_review: flagged,
            needsReview: flagged,
            ...(flagged
                ? { is_reviewed: false, isReviewed: false }
                : {}),
        };

        // Reflect the flag change immediately while the server saves it.
        updateResultComment(optimisticComment);
        publishCommentStatusUpdate(optimisticComment);

        return (async () => {
            try {
                const updatedComment = await runStatusSave(() =>
                    flagComment(
                        comment.id,
                        flagged,
                        activeWorkspaceId
                    )
                );

                updateResultComment(updatedComment);
                publishCommentStatusUpdate(updatedComment);
                return updatedComment;
            } catch (err) {
                console.error(
                    "Failed to update comment flag:",
                    err
                );

                updateResultComment(previousStatus);
                publishCommentStatusUpdate(previousStatus);
                setError("Failed to update comment flag.");
                notify("Failed to update comment flag.", "error", 3000);
                throw err;
            }
        })();
    };

    const handleRefreshComment = useCallback(async (comment) => {
        try {
            const updated = await getComment(comment.id, activeWorkspaceId);

            notify(
                "Comment refreshed successfully.",
                "success",
                2000
            );

            updateResultComment(updated);
            return updated;
        } catch (err) {
            setError(
                err.response?.data?.detail ??
                err.message ??
                "Failed to refresh comment."
            );
        }
    }, [activeWorkspaceId, notify, updateResultComment]);


    const handleLoadReplies = useCallback(
        async (comment, pagination) => {
            return getCommentReplies(comment.id, {
                page: pagination.page,
                pageSize: pagination.page_size,
                excludeIds: pagination.exclude_ids ?? [],
                workspaceId: activeWorkspaceId,
                filters: appliedFilters,
            });
        },
        [activeWorkspaceId, appliedFilters]
    );


    const handleFilterByVideo = useCallback(
        (comment) => {
            const videoId = comment.video_id ?? comment.videoId;

            if (videoId) {
                updateDraftFilter("video_id", [
                    ...new Set([...draftFilters.video_id, videoId]),
                ]);
            }
        },
        [draftFilters.video_id, updateDraftFilter]
    );

    const handleFilterByAuthor = useCallback(
        (comment) => {
            const authorChannelId =
                comment.author_channel_id ??
                comment.authorChannelId;

            if (authorChannelId) {
                updateDraftFilter("author_channel_id", [
                    ...new Set([
                        ...draftFilters.author_channel_id,
                        authorChannelId,
                    ]),
                ]);
            }
        },
        [draftFilters.author_channel_id, updateDraftFilter]
    );

    const handleOpenOnYouTube = useCallback((comment) => {
        const videoId = comment.video_id ?? comment.videoId;

        if (!videoId || !comment.id) {
            return;
        }

        const url = new URL("https://www.youtube.com/watch");

        url.searchParams.set("v", videoId);
        url.searchParams.set("lc", comment.id);

        window.open(
            url.toString(),
            "_blank",
            "noopener,noreferrer"
        );
    }, []);

    const activeFilterCount = Object.entries(draftFilters).filter(
        ([key, value]) =>
            key !== "sort" &&
            key !== "textOperator" &&
            key !== "handleOperator" &&
            key !== "textCaseSensitive" &&
            value !== "" &&
            value !== "all" &&
            value !== "any" &&
            value !== false &&
            (!Array.isArray(value) || value.length > 0)
    ).length;

    const [pageInput, setPageInput] = useState(String(page));

        useEffect(() => {
             setPageInput(String(page)); 
        }, [page]);

    if (collectionStatus === "unscanned") {
        const parsedEstimate = unscannedEstimate == null
            ? null
            : Number(unscannedEstimate);
        const hasEstimate = Number.isFinite(parsedEstimate) && parsedEstimate >= 0;
        const formattedEstimate = hasEstimate
            ? new Intl.NumberFormat().format(parsedEstimate)
            : null;

        return (
            <main className="management-page">
                <header className="management-page__header">
                    <div>
                        <h1>Unscanned comments</h1>
                        <p>
                            {selectedVideoId
                                ? `Video ${selectedVideoId}`
                                : "Video comment collection status"}
                        </p>
                    </div>
                </header>

                <section className="comments-unscanned-state">
                    <div className="comments-unscanned-state__icon" aria-hidden="true">
                        ↻
                    </div>
                    {hasEstimate ? (
                        <h2>
                            {parsedEstimate === 0
                                ? "No unscanned comments are estimated"
                                : `About ${formattedEstimate} comments are not collected yet`}
                        </h2>
                    ) : (
                        <h2>The number of unscanned comments is unknown</h2>
                    )}
                    <p>
                        This estimate compares YouTube’s reported comment total
                        with comments saved in the app. YouTube’s total can be
                        rounded or stale.
                    </p>
                    <p>
                        Comments that have not been collected do not have saved
                        text or IDs to show here. After a scan, you can review
                        the collected comments for this video.
                    </p>
                    <div className="comments-unscanned-state__actions">
                        <button
                            type="button"
                            className="management-button management-button--primary"
                            onClick={() => {
                                if (!selectedVideoId) {
                                    navigate("/comments");
                                    return;
                                }

                                const params = new URLSearchParams({
                                    video_id: selectedVideoId,
                                });
                                navigate(`/comments?${params.toString()}`);
                            }}
                        >
                            View collected comments
                        </button>
                        <button
                            type="button"
                            className="management-button"
                            onClick={() => navigate("/videos")}
                        >
                            Back to videos
                        </button>
                    </div>
                </section>
            </main>
        );
    }

    return (
        <main className="management-page">
            <CommentStatusCursor busy={pendingStatusSaves > 0} />
            <header className="management-page__header">
                <div>
                    <h1>Comment Search</h1>
                    <p>
                        Search, filter, and review collected YouTube comments.
                    </p>
                </div>
            </header>

            <section className="management-filters">
                <div className="management-filters__primary">
                    <MultiValueInput
                        label="Comment text"
                        values={draftFilters.text}
                        onChange={(values) => updateDraftFilter("text", values)}
                        placeholder="Enter a word or phrase"
                        operator={draftFilters.textOperator}
                        onOperatorChange={(value) =>
                            updateDraftFilter("textOperator", value)
                        }
                        controls={
                            <FilterToggle
                                active={draftFilters.textCaseSensitive}
                                onClick={() =>
                                    updateDraftFilter(
                                        "textCaseSensitive",
                                        !draftFilters.textCaseSensitive
                                    )
                                }
                            >
                                Match case
                            </FilterToggle>
                        }
                    />

                    <MultiValueInput
                        label="Author Handle"
                        values={draftFilters.handle}
                        onChange={(values) => updateDraftFilter("handle", values)}
                        operator={draftFilters.handleOperator}
                        onOperatorChange={(operator) => {
                            if (draftFilters.exactHandle && operator === "AND") return;
                            updateDraftFilter("handleOperator", operator);
                        }}
                        disabledOperators={draftFilters.exactHandle ? ["AND"] : []}
                        inputDisabled={draftFilters.author_channel_id.length > 0}
                        controls={
                            <>
                                <FilterToggle
                                    active={draftFilters.exactHandle}
                                    onClick={() => {
                                        const next = !draftFilters.exactHandle;

                                        if (next) {
                                            updateDraftFilter("handleOperator", "OR");
                                        }

                                        updateDraftFilter("exactHandle", next);
                                    }}
                                >
                                    Match exact handle
                                </FilterToggle>
                            </>
                        }
                    />
                </div>

                <div className="management-filters__controls">
                    <MultiValueInput
                        label="Channel IDs"
                        values={draftFilters.channel_id}
                        onChange={(values) =>
                            updateDraftFilter("channel_id", values)
                        }
                        placeholder="Enter a channel ID"
                        inputDisabled={draftFilters.video_id.length > 0}
                    />

                    <MultiValueInput
                        label="Video IDs"
                        values={draftFilters.video_id}
                        onChange={(values) =>
                            updateDraftFilter("video_id", values)
                        }
                        placeholder="Enter a video ID"
                        inputDisabled={draftFilters.channel_id.length > 0}
                    />

                    <MultiValueInput
                        label="Comment Author ID"
                        values={draftFilters.author_channel_id}
                        onChange={(values) =>
                            updateDraftFilter("author_channel_id", values)
                        }
                        placeholder="Enter a comment author ID"
                        inputDisabled={draftFilters.handle.length > 0}
                    />

                    <label className="management-field">
                        <span>Sort by</span>
                        <select
                            value={draftFilters.sort}
                            onChange={(event) =>
                                updateDraftFilter("sort", event.target.value)
                            }
                        >
                            <option value="newest">Newest first</option>
                            <option value="oldest">Oldest first</option>
                            <option value="mostLiked">Most likes</option>
                            <option value="leastLiked">Fewest likes</option>
                            <option value="recentlyCollected">Recently collected</option>
                        </select>
                    </label>

                    <label className="management-field">
                        <span>Review status</span>
                        <select
                            value={draftFilters.status}
                            onChange={(event) =>
                                updateDraftFilter("status", event.target.value)
                            }
                        >
                            <option value="all">All comments</option>
                            <option value="review">Reviewed</option>
                            <option value="unreviewed">Unreviewed</option>
                            <option value="flagged">Flagged</option>
                        </select>
                    </label>
                </div>

                <div className="management-filter-context">
                    <span className="management-filter-context__label">
                        Result context
                    </span>

                    <div className="management-filter-context__options">
                        <FilterToggle
                            active={draftFilters.showReplies}
                            onClick={() =>
                                handleContextFilterChange(
                                    "showReplies",
                                    !draftFilters.showReplies
                                )
                            }
                            title="Display replies beneath matching comments. Parent comments are automatically included."
                        >
                            Show replies
                        </FilterToggle>

                        <FilterToggle
                            active={draftFilters.showParents}
                            onClick={() =>
                                handleContextFilterChange(
                                    "showParents",
                                    !draftFilters.showParents
                                )
                            }
                            disabled={draftFilters.showReplies}
                            title={
                                draftFilters.showReplies
                                    ? "Show Parents is automatically enabled when Show Replies is active."
                                    : "Display parent comments above matching replies."
                            }
                        >
                            Show parents
                        </FilterToggle>
                    </div>
                </div>

                <button
                    type="button"
                    className="management-filters__toggle"
                    onClick={() => setAdvancedOpen((open) => !open)}
                    aria-expanded={advancedOpen}
                >
                    {advancedOpen ? "Hide advanced filters" : "Show advanced filters"}
                    <span>{advancedOpen ? "−" : "+"}</span>
                </button>

                {advancedOpen && (
                    <div className="management-filters__advanced">
                        <label className="management-field">
                            <span>Minimum likes</span>
                            <input
                                type="number"
                                min="0"
                                value={draftFilters.minLikes}
                                onChange={(event) =>
                                    updateDraftFilter("minLikes", event.target.value)
                                }
                            />
                        </label>

                        <label className="management-field">
                            <span>Maximum likes</span>
                            <input
                                type="number"
                                min="0"
                                value={draftFilters.maxLikes}
                                onChange={(event) =>
                                    updateDraftFilter("maxLikes", event.target.value)
                                }
                            />
                        </label>

                        <label className="management-field">
                            <span>Posted within</span>
                            <select
                                value={draftFilters.dateRange}
                                onChange={(event) =>
                                    updateDraftFilter("dateRange", event.target.value)
                                }
                            >
                                <option value="any">Any time</option>
                                <option value="day">Last 24 hours</option>
                                <option value="week">Last 7 days</option>
                                <option value="month">Last 30 days</option>
                                <option value="year">Last 365 days</option>
                            </select>
                        </label>

                        <label className="management-field">
                            <span>Collected within</span>
                            <select
                                value={draftFilters.collectedWithin}
                                onChange={(event) =>
                                    updateDraftFilter(
                                        "collectedWithin",
                                        event.target.value
                                    )
                                }
                            >
                                <option value="any">Any time</option>
                                <option value="day">Last 24 hours</option>
                                <option value="week">Last 7 days</option>
                                <option value="month">Last 30 days</option>
                                <option value="year">Last 365 days</option>
                            </select>
                        </label>

                        <label className="management-field">
                            <span>Edited status</span>
                            <select
                                value={draftFilters.edited}
                                onChange={(event) =>
                                    updateDraftFilter("edited", event.target.value)
                                }
                            >
                                <option value="all">All comments</option>
                                <option value="edited">Edited only</option>
                                <option value="unedited">Unedited only</option>
                            </select>
                        </label>

                        <label className="management-field">
                            <span>Visibility</span>
                            <select
                                value={draftFilters.visibility}
                                onChange={(event) =>
                                    updateDraftFilter("visibility", event.target.value)
                                }
                            >
                                <option value="all">All comments</option>
                                <option value="visible">Visible only</option>
                                <option value="hidden">Hidden only</option>
                            </select>
                        </label>
                    </div>
                )}

                <div className="management-filters__footer">
                    <div className="management-filters__status">
                        <span className="management-filters__count">
                            {activeFilterCount} active filters
                        </span>

                        {isDirty && (
                            <span className="management-filters__dirty">
                                Unapplied changes
                            </span>
                        )}
                    </div>

                    <div className="management-filters__actions">
                        <button
                            type="button"
                            className="management-button"
                            onClick={clearFilters}
                        >
                            Clear filters
                        </button>

                        <button
                            type="button"
                            className="management-button management-button--primary"
                            onClick={handleApplyFilters}
                            disabled={!isDirty}
                        >
                            Apply filters
                        </button>
                    </div>
                </div>
            </section>

            <section className="management-results">
                <header className="management-results__header">
                    <div className="management-results__summary">
                        <div className="management-results__title">
                            <h2 ref={resultsHeadingRef} className="results-heading">
                                Results
                            </h2>
                            <p>{result.total.toLocaleString()} comments found</p>
                        </div>

                        <button
                            type="button"
                            className="management-button"
                            onClick={() => setFlagResultsOpen(true)}
                            disabled={result.total === 0}
                        >
                            Flag all results
                        </button>
                    </div>

                    <div className="management-results__actions">
                        <label className="management-field management-results__page-size">
                            <span>Per page</span>
                            <select
                                value={pageSize}
                                onChange={(event) => {
                                    setPageSize(Number(event.target.value));
                                    setPage(1);
                                }}
                            >
                                <option value={12}>12</option>
                                <option value={24}>24</option>
                                <option value={48}>48</option>
                                <option value={100}>100</option>
                            </select>
                        </label>
                    </div>
                </header>

                {loading ? (
                    <div className="management-empty">
                        <p>Loading comments...</p>
                    </div>
                ) : error ? (
                    <div className="management-empty">
                        <h3>Unable to load comments</h3>
                        <p>{error}</p>
                    </div>
                ) : result.items.length > 0 ? (
                    <>
                        <div
                            className="comment-selection-bar"
                            role="toolbar"
                            aria-label="Selected comment actions"
                        >
                            <span className="comment-selection-bar__count">
                                {selectedIds.size === 0
                                    ? "Select comments to flag or review them together."
                                    : `${selectedIds.size} selected`}
                            </span>

                            <div className="comment-selection-bar__actions">
                                <button
                                    type="button"
                                    className="management-button"
                                    onClick={handleSelectPage}
                                    disabled={isUpdatingSelection}
                                >
                                    Select page
                                </button>

                                {Object.entries(SELECTION_ACTIONS).map(
                                    ([action, { label }]) => (
                                        <button
                                            key={action}
                                            type="button"
                                            className="management-button"
                                            onClick={() =>
                                                handleSelectionAction(action)
                                            }
                                            disabled={
                                                selectedIds.size === 0 ||
                                                isUpdatingSelection
                                            }
                                        >
                                            {label}
                                        </button>
                                    )
                                )}

                                <button
                                    type="button"
                                    className="management-button"
                                    onClick={() => setSelectedIds(new Set())}
                                    disabled={
                                        selectedIds.size === 0 ||
                                        isUpdatingSelection
                                    }
                                >
                                    Clear
                                </button>
                            </div>
                        </div>

                        <CommentList
                            comments={result.items}
                            bulkFlagUpdate={bulkFlagUpdate}
                            commentStatusUpdate={commentStatusUpdate}
                            onToggleReviewed={handleToggleReviewed}
                            onToggleFlag={handleToggleFlag}
                            selectedIds={selectedIds}
                            onToggleSelected={handleToggleSelected}
                            onRefresh={handleRefreshComment}
                            onFilterByVideo={handleFilterByVideo}
                            onFilterByAuthor={handleFilterByAuthor}
                            onOpenOnYouTube={handleOpenOnYouTube}
                            onLoadReplies={handleLoadReplies}
                        />

                        <div className="management-pagination">
                            <button
                                type="button"
                                className="management-button"
                                disabled={page <= 1}
                                onClick={() => {
                                    setPage((current) => current - 1);
                                }}
                            >
                                Previous
                            </button>
                            
                            <span>
                                Page{" "}
                                <input
                                    type="number"
                                    className="management-page-input"
                                    min={1}
                                    max={totalPages}
                                    value={pageInput}
                                    onChange={(event) => { setPageInput(event.target.value); }}
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                            event.preventDefault();

                                            const value = Number(pageInput);

                                            if (value >= 1 && value <= totalPages) {
                                                setPage(value);
                                            } else {
                                                setPageInput(String(page));
                                            }
                                        }
                                    }}
                                />{" "}
                                of {totalPages}
                            </span>
                            <button
                                type="button"
                                className="management-button"
                                disabled={page >= totalPages}
                                onClick={() => {
                                    setPage((current) => current + 1);
                                }}
                            >
                                Next
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="management-empty">
                        <h3>No comments found</h3>
                        <p>
                            Try changing your search terms or removing filters.
                        </p>
                        <button
                            type="button"
                            onClick={clearFilters}
                        >
                            Clear all filters
                        </button>
                    </div>
                )}
            </section>

            <ConfirmationModal
                open={!!reviewConfirmation}
                title="Mark flagged comment as reviewed?"
                description="This comment is currently flagged for review. Marking it as reviewed will remove its flag."
                confirmLabel="Mark as reviewed"
                checkboxLabel="Don't show again this session"
                checkboxChecked={skipFlaggedReviewConfirmation}
                onCheckboxChange={setSkipFlaggedReviewConfirmation}
                onClose={() => setReviewConfirmation(null)}
                onConfirm={async () => {
                    const pending = reviewConfirmation;
                    if (!pending) return;

                    setReviewConfirmation(null);

                    try {
                        await saveCommentReviewed(pending.comment, pending.reviewed);

                        if (skipFlaggedReviewConfirmation) {
                            setSkipFlaggedReviewConfirmation(true);
                        }
                    } catch {
                        // saveCommentReviewed already handles the error.
                    }
                }}
            />

            <FlagResultsModal
                open={flagResultsOpen}
                scope="comments"
                isSubmitting={isBulkFlagging}
                onConfirm={handleFlagResults}
                onClose={() => setFlagResultsOpen(false)}
            />
        </main>
    );
}

export default Comments;
