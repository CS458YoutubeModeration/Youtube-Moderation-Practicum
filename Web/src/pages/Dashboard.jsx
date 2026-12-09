// src/pages/Dashboard.jsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getComments } from "../api/comments";
import { getWorkspaceMembers } from "../api/invitations";
import { useWorkspace } from "../contexts/WorkspaceContext";
import "../styles/style.css";
import "../styles/Dashboard.css";

const topCommenters = [
    { username: "User123", comments: 245 },
    { username: "GamingFan", comments: 189 },
    { username: "Alex", comments: 132 },
];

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
                    {topCommenters.map((user, index) => (
                        <div className="top-commenter" key={user.username}>
                            <span className="commenter-rank">
                                #{index + 1}
                            </span>
                            <span className="commenter-name">
                                {user.username}
                            </span>
                            <span className="commenter-count">
                                {user.comments} comments
                            </span>
                        </div>
                    ))}
                </div>
            </section>
        </div>
    );
}

export default Dashboard;
