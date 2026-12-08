// pages/ModerationLog.jsx
import { useEffect, useState } from "react";

import { getModLogs } from "../api/modLogs";
import { useWorkspace } from "../contexts/WorkspaceContext";
import "../styles/ManagementPage.css";
import "../styles/ModerationLog.css";

const PAGE_SIZE = 50;

const ACTION_OPTIONS = [
    { value: "", label: "All actions" },
    { value: "comment_flagged", label: "Flagged" },
    { value: "comment_unflagged", label: "Unflagged" },
    { value: "comment_reviewed", label: "Reviewed" },
    { value: "comment_unreviewed", label: "Unreviewed" },
    { value: "video_excluded", label: "Excluded" },
    { value: "video_included", label: "Included" },
    { value: "moderator_added", label: "Moderator added" },
    { value: "moderator_removed", label: "Moderator removed" },
    { value: "moderator_left", label: "Moderator left" },
    { value: "channel_added", label: "Channel added" },
    { value: "channel_removed", label: "Channel removed" },
    { value: "invitation_created", label: "Invitation created" },
    { value: "invitation_revoked", label: "Invitation revoked" },
    { value: "api_key_switched", label: "API key switched" },
];

const ACTION_LABELS = {
    comment_flagged: "Flagged",
    comment_unflagged: "Unflagged",
    comment_reviewed: "Reviewed",
    comment_unreviewed: "Unreviewed",
    video_excluded: "Excluded",
    video_included: "Included",
    moderator_added: "Moderator added",
    moderator_removed: "Moderator removed",
    moderator_left: "Moderator left",
    channel_added: "Channel added",
    channel_removed: "Channel removed",
    invitation_created: "Invitation created",
    invitation_revoked: "Invitation revoked",
    api_key_switched: "API key switched",
};

function formatTime(value) {
    if (!value) return "";

    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "medium",
    }).format(new Date(value));
}

function LogDetails({ log }) {
    const comments = log.details?.comments || [];
    const videos = log.details?.videos || [];
    const totalComments = log.details?.comment_ids?.length || 0;

    if (comments.length === 0 && videos.length === 0) {
        return <span>{log.log_content}</span>;
    }

    return (
        <details className="mod-log__details">
            <summary>{log.log_content}</summary>

            {comments.length > 0 && (
                <ul className="mod-log__items">
                    {comments.map((comment) => (
                        <li key={comment.id}>
                            <span className="mod-log__author">
                                {comment.author || "Unknown author"}
                            </span>
                            <span className="mod-log__snippet">
                                {comment.text_snippet || "(no text)"}
                            </span>
                            <span className="mod-log__id">{comment.id}</span>
                        </li>
                    ))}
                    {log.details?.truncated && (
                        <li className="mod-log__more">
                            …and {totalComments - comments.length} more
                        </li>
                    )}
                </ul>
            )}

            {videos.length > 0 && (
                <ul className="mod-log__items">
                    {videos.map((video) => (
                        <li key={video.id}>
                            {video.comment_count != null && (
                                <span className="mod-log__author">
                                    {video.comment_count.toLocaleString()}{" "}
                                    {video.comment_count === 1
                                        ? "comment"
                                        : "comments"}
                                </span>
                            )}
                            <span className="mod-log__snippet">
                                {video.title || "(untitled)"}
                            </span>
                            <span className="mod-log__id">{video.id}</span>
                        </li>
                    ))}
                </ul>
            )}
        </details>
    );
}

function ModerationLog() {
    const { activeWorkspaceId } = useWorkspace();

    const [action, setAction] = useState("");
    const [page, setPage] = useState(1);
    const [logs, setLogs] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(0);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        setPage(1);
    }, [action, activeWorkspaceId]);

    useEffect(() => {
        if (!activeWorkspaceId) {
            setLogs([]);
            setTotal(0);
            setTotalPages(0);
            return undefined;
        }

        const controller = new AbortController();

        async function fetchLogs() {
            setLoading(true);
            setError(null);

            try {
                const data = await getModLogs(
                    activeWorkspaceId,
                    { action, page, pageSize: PAGE_SIZE },
                    controller.signal
                );

                setLogs(data.items);
                setTotal(data.total);
                setTotalPages(data.total_pages);
            } catch (err) {
                if (controller.signal.aborted) return;

                setError(
                    err.response?.data?.detail ||
                        "Failed to load the moderation log."
                );
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        fetchLogs();

        return () => controller.abort();
    }, [activeWorkspaceId, action, page]);

    return (
        <main className="management-page">
            <header className="management-page__header">
                <div>
                    <h1>Moderation Log</h1>
                    <p>
                        A record of comments flagged, unflagged, reviewed or
                        unreviewed, videos
                        excluded or included, and moderators or channels added
                        or removed in this workspace.
                    </p>
                </div>

                <span className="management-page__count">
                    {total.toLocaleString()} entries
                </span>
            </header>

            <div className="mod-log__toolbar">
                <label className="mod-log__filter">
                    <span>Action</span>
                    <select
                        value={action}
                        onChange={(event) => setAction(event.target.value)}
                    >
                        {ACTION_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            {error && (
                <div className="mod-log__error" role="alert">
                    {error}
                </div>
            )}

            {!activeWorkspaceId ? (
                <div className="management-empty">
                    Select a workspace to view its moderation log.
                </div>
            ) : loading && logs.length === 0 ? (
                <div className="management-empty">Loading…</div>
            ) : logs.length === 0 && !error ? (
                <div className="management-empty">
                    No moderation actions recorded yet.
                </div>
            ) : (
                <div className="mod-log__table-wrap">
                    <table className="mod-log__table">
                        <thead>
                            <tr>
                                <th>Time</th>
                                <th>Action</th>
                                <th>Details</th>
                                <th>By</th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.map((log) => (
                                <tr key={log.log_id}>
                                    <td className="mod-log__time" data-label="Time">
                                        <time dateTime={log.date_changed}>
                                            {formatTime(log.date_changed)}
                                        </time>
                                    </td>
                                    <td data-label="Action">
                                        <span
                                            className={`mod-log__badge mod-log__badge--${log.action}`}
                                        >
                                            {ACTION_LABELS[log.action] ||
                                                log.action}
                                        </span>
                                    </td>
                                    <td data-label="Details">
                                        <LogDetails log={log} />
                                    </td>
                                    <td className="mod-log__by" data-label="By">
                                        {log.account_username || "—"}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {totalPages > 1 && (
                <nav
                    className="management-pagination"
                    aria-label="Moderation log pages"
                >
                    <button
                        type="button"
                        className="management-button"
                        onClick={() => setPage((current) => current - 1)}
                        disabled={page <= 1 || loading}
                    >
                        Previous
                    </button>
                    <span>
                        Page {page} of {totalPages}
                    </span>
                    <button
                        type="button"
                        className="management-button"
                        onClick={() => setPage((current) => current + 1)}
                        disabled={page >= totalPages || loading}
                    >
                        Next
                    </button>
                </nav>
            )}
        </main>
    );
}

export default ModerationLog;
