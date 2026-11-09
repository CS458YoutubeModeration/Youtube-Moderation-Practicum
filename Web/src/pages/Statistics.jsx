
import React, { useEffect, useState } from "react";
import { getStatistics } from "../api/Statistics";
import "../styles/Statistics.css";

function Statistics() {
    const [stats, setStats] = useState({
        unreviewed_comments: 0,
        marked_comments: 0,
        top_commenters: [],
        hidden_users: 0
    });

    useEffect(() => {
        async function loadStatistics() {
            try {
                const data = await getStatistics();
                setStats(data);
            } catch (error) {
                console.error("Failed to load statistics:", error);
            }
        }

        loadStatistics();
    }, []);

    return (
        <div className="statistics-page">

            <h1>Moderation Statistics</h1>

            <p className="statistics-subtitle">
                Overview of your channel's moderation activity
            </p>

            <div className="statistics-grid">

                {/* Unreviewed Comments */}
                <div className="stat-card">
                    <div className="stat-icon blue">💬</div>
                    <h2>{stats.unreviewed_comments}</h2>
                    <h3>Unreviewed Comments</h3>
                    <p>Awaiting moderation</p>
                </div>

                {/* Marked Comments */}
                <div className="stat-card">
                    <div className="stat-icon green">✓</div>
                    <h2>{stats.marked_comments}</h2>
                    <h3>Marked Comments</h3>
                    <p>Reviewed or flagged</p>
                </div>

                {/* Top Commenters */}
                <div className="stat-card">
                    <div className="stat-icon purple">👥</div>
                    <h2>{stats.top_commenters.length}</h2>
                    <h3>Top Commenters</h3>
                    <p>Most active users</p>
                </div>

                {/* Hidden Users */}
                <div className="stat-card">
                    <div className="stat-icon red">⊗</div>
                    <h2>{stats.hidden_users}</h2>
                    <h3>Hidden Users</h3>
                    <p>Hidden by moderation</p>
                </div>

            </div>

            {/* Top Commenters Table */}
            <div className="commenters-section">

                <h2>Top Commenters</h2>

                <table>
                    <thead>
                        <tr>
                            <th>Username</th>
                            <th>Comments</th>
                        </tr>
                    </thead>

                    <tbody>
                        {stats.top_commenters.map((user, index) => (
                            <tr key={index}>
                                <td>{user.username}</td>
                                <td>{user.comments}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>

            </div>

        </div>
    );
}

export default Statistics;
