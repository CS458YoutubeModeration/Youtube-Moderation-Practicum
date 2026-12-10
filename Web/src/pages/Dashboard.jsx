// src/pages/Dashboard.jsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getComments, getTopCommenters } from "../api/comments";
import { getWorkspaceMembers } from "../api/invitations";
import { useWorkspace } from "../contexts/WorkspaceContext";
import "../styles/style.css";
import "../styles/Dashboard.css";

const formatCount = (value) =>
    new Intl.NumberFormat("en-US").format(value ?? 0);

function CommenterList({
    commenters,
    emptyText = "No comments yet.",
    metric = "comments",
}) {
    if (commenters.length === 0) {
        return <p className="dashboard-empty">{emptyText}</p>;
    }

    return commenters.map((commenter, index) => {
        const count = metric === "likes"
            ? commenter.totalLikeCount
            : commenter.commentCount;
        const countLabel = metric === "likes"
            ? count === 1 ? "like" : "likes"
            : count === 1 ? "comment" : "comments";

        return (
            <div
                className="top-commenter"
                key={commenter.authorChannelId ?? index}
            >
                <span className="commenter-rank">#{index + 1}</span>
                {commenter.avatarUrl && (
                    <img
                        className="commenter-avatar"
                        src={commenter.avatarUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={(event) => {
                            event.currentTarget.style.display = "none";
                        }}
                    />
                )}
                <span className="commenter-name">{commenter.name}</span>
                <span className="commenter-count">
                    {formatCount(count)} {countLabel}
                </span>
            </div>
        );
    });
}

function Dashboard() {
    const navigate = useNavigate();
    const { activeWorkspaceId } = useWorkspace();

    const [unreviewedCount, setUnreviewedCount] = useState(0);
    const [markedCount, setMarkedCount] = useState(0);
    const [moderatorCount, setModeratorCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [moderatorsLoading, setModeratorsLoading] = useState(true);
    const [moderatorsError, setModeratorsError] = useState(false);

    const [topCommenters, setTopCommenters] = useState({
        workspace: [],
        topLikedWorkspace: [],
        channels: [],
    });
    const [commentersLoading, setCommentersLoading] = useState(true);
    const [commentersError, setCommentersError] = useState(null);

    useEffect(() => {
        let cancelled = false;

        if (!activeWorkspaceId) {
            setTopCommenters({
                workspace: [],
                topLikedWorkspace: [],
                channels: [],
            });
            setCommentersLoading(false);
            return undefined;
        }

        setCommentersLoading(true);
        setCommentersError(null);

        getTopCommenters(activeWorkspaceId)
            .then((data) => {
                if (!cancelled) setTopCommenters(data);
            })
            .catch((err) => {
                if (!cancelled) {
                    setTopCommenters({
                        workspace: [],
                        topLikedWorkspace: [],
                        channels: [],
                    });
                    setCommentersError("Unable to load top commenters.");
                    console.error("Dashboard top commenters error:", err);
                }
            })
            .finally(() => {
                if (!cancelled) setCommentersLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [activeWorkspaceId]);

    useEffect(() => {
        let cancelled = false;

        async function fetchDashboardCounts() {
            if (!activeWorkspaceId) {
                setUnreviewedCount(0);
                setMarkedCount(0);
                setLoading(false);
                setModeratorsLoading(false);
                setModeratorCount(0);
                setError(null);
                setModeratorsError(false);
                return;
            }

            setLoading(true);
            setError(null);
            setModeratorsLoading(true);
            setModeratorsError(false);

            const fetchCommentCounts = async () => {
                try {
                    const [unreviewedData, markedData] = await Promise.all([
                        getComments({
                            workspace_id: activeWorkspaceId,
                            status: "unreviewed",
                            page: 1,
                            page_size: 1,
                        }),
                        getComments({
                            workspace_id: activeWorkspaceId,
                            status: "flagged",
                            page: 1,
                            page_size: 1,
                        }),
                    ]);

                    if (!cancelled) {
                        setUnreviewedCount(unreviewedData.total ?? 0);
                        setMarkedCount(markedData.total ?? 0);
                    }
                } catch (err) {
                    if (!cancelled) {
                        setError("Unable to load dashboard comment counts.");
                        console.error("Dashboard comments error:", err);
                    }
                } finally {
                    if (!cancelled) {
                        setLoading(false);
                    }
                }
            };

            const fetchModeratorCount = async () => {
                try {
                    const workspaceMembers = await getWorkspaceMembers(
                        activeWorkspaceId
                    );

                    if (!cancelled) {
                        const moderators = workspaceMembers?.members ?? [];
                        setModeratorCount(
                            moderators.filter(
                                (member) => member.role === "moderator"
                            ).length
                        );
                    }
                } catch (err) {
                    if (!cancelled) {
                        setModeratorsError(true);
                        console.error("Dashboard moderators error:", err);
                    }
                } finally {
                    if (!cancelled) {
                        setModeratorsLoading(false);
                    }
                }
            };

            fetchCommentCounts();
            fetchModeratorCount();
        }

        fetchDashboardCounts();

        return () => {
            cancelled = true;
        };
    }, [activeWorkspaceId]);

    const openUnreviewedComments = () => {
        navigate("/comments?sort=newest&status=unreviewed");
    };

    const openMarkedComments = () => {
        navigate("/comments?sort=newest&status=flagged");
    };

    return (
        <div className="dashboard">
            <section className="dashboard-header">
                <h1>Dashboard</h1>
                <p>Overview of your channel's moderation activity.</p>
            </section>

            <section className="dashboard-stats">
                <button
                    type="button"
                    className="dashboard-card dashboard-card--clickable"
                    onClick={openUnreviewedComments}
                >
                    <h3>Unreviewed Comments</h3>
                    <p className="dashboard-stat-number">
                        {loading ? "..." : error ? "--" : unreviewedCount}
                    </p>
                    <span className="dashboard-card-link">View</span>
                </button>

                <button
                    type="button"
                    className="dashboard-card dashboard-card--clickable"
                    onClick={openMarkedComments}
                >
                    <h3>Flagged Comments</h3>
                    <p className="dashboard-stat-number">
                        {loading ? "..." : error ? "--" : markedCount}
                    </p>
                    <span className="dashboard-card-link">View</span>
                </button>

                <button
                    type="button"
                    className="dashboard-card dashboard-card--clickable"
                    onClick={() => navigate("/moderators")}
                >
                    <h3>Moderators</h3>
                    <p className="dashboard-stat-number">
                        {moderatorsLoading
                            ? "..."
                            : moderatorsError
                              ? "--"
                              : moderatorCount}
                    </p>
                    <span className="dashboard-card-link">Manage</span>
                </button>
            </section>

            <section className="dashboard-section">
                <h2>Top Commenters</h2>
                <div className="dashboard-card">
                    {commentersLoading ? (
                        <p className="dashboard-empty">Loading...</p>
                    ) : commentersError ? (
                        <p className="dashboard-empty">{commentersError}</p>
                    ) : (
                        <CommenterList
                            commenters={topCommenters.workspace}
                        />
                    )}
                </div>

                {!commentersLoading &&
                    !commentersError &&
                    topCommenters.channels.length > 0 && (
                        <>
                            <h3 className="dashboard-subheading">
                                By channel
                            </h3>
                            <div className="dashboard-channel-grid">
                                {topCommenters.channels.map((channel) => (
                                    <article
                                        className="dashboard-card dashboard-channel-card"
                                        key={channel.id}
                                    >
                                        <button
                                            type="button"
                                            className="dashboard-channel-card__header"
                                            onClick={() =>
                                                navigate(
                                                    `/videos?channelId=${encodeURIComponent(channel.id)}`
                                                )
                                            }
                                            aria-label={`View videos for ${channel.name}`}
                                        >
                                            <img
                                                className="dashboard-channel-card__avatar"
                                                src={channel.avatar}
                                                alt={`${channel.name} avatar`}
                                                onError={(event) => {
                                                    event.currentTarget.style.display = "none";
                                                }}
                                            />
                                            <span className="dashboard-channel-card__name">
                                                {channel.name}
                                            </span>
                                        </button>

                                        <CommenterList
                                            commenters={channel.topCommenters}
                                        />
                                    </article>
                                ))}
                            </div>
                        </>
                    )}
            </section>

            <section className="dashboard-section">
                <h2>Top Commenters by Likes</h2>
                {!commentersLoading && !commentersError && (
                    <h3 className="dashboard-subheading">Across all channels</h3>
                )}
                <div className="dashboard-card">
                    {commentersLoading ? (
                        <p className="dashboard-empty">Loading...</p>
                    ) : commentersError ? (
                        <p className="dashboard-empty">{commentersError}</p>
                    ) : (
                        <CommenterList
                            commenters={topCommenters.topLikedWorkspace}
                            metric="likes"
                            emptyText="No liked comments yet."
                        />
                    )}
                </div>

                {!commentersLoading &&
                    !commentersError &&
                    topCommenters.channels.length > 0 && (
                        <>
                            <h3 className="dashboard-subheading">
                                By channel
                            </h3>
                            <div className="dashboard-channel-grid">
                                {topCommenters.channels.map((channel) => (
                                    <article
                                        className="dashboard-card dashboard-channel-card"
                                        key={channel.id}
                                    >
                                        <button
                                            type="button"
                                            className="dashboard-channel-card__header"
                                            onClick={() =>
                                                navigate(
                                                    `/videos?channelId=${encodeURIComponent(channel.id)}`
                                                )
                                            }
                                            aria-label={`View videos for ${channel.name}`}
                                        >
                                            <img
                                                className="dashboard-channel-card__avatar"
                                                src={channel.avatar}
                                                alt={`${channel.name} avatar`}
                                                onError={(event) => {
                                                    event.currentTarget.style.display = "none";
                                                }}
                                            />
                                            <span className="dashboard-channel-card__name">
                                                {channel.name}
                                            </span>
                                        </button>

                                        <CommenterList
                                            commenters={channel.topLikedCommenters}
                                            metric="likes"
                                            emptyText="No liked comments yet."
                                        />
                                    </article>
                                ))}
                            </div>
                        </>
                    )}
            </section>
        </div>
    );
}

export default Dashboard;
