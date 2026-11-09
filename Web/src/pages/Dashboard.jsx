import "../styles/style.css";
import "../styles/Dashboard.css";

const dashboardStats = {
    unreviewedComments: 128,
    markedComments: 34,
    hiddenUsers: 12,
};

const topCommenters = [
    { username: "User123", comments: 245 },
    { username: "GamingFan", comments: 189 },
    { username: "Alex", comments: 132 },
];

function Dashboard() {
    return (
        <div className="dashboard">
            <section className="dashboard-header">
                <h1>Dashboard</h1>
                <p>Overview of your channel's moderation activity.</p>
            </section>

            <section className="dashboard-stats">
                <div className="dashboard-card">
                    <h3>Unreviewed Comments</h3>
                    <p className="dashboard-stat-number">
                        {dashboardStats.unreviewedComments}
                    </p>
                </div>

                <div className="dashboard-card">
                    <h3>Marked Comments</h3>
                    <p className="dashboard-stat-number">
                        {dashboardStats.markedComments}
                    </p>
                </div>

                <div className="dashboard-card">
                    <h3>Hidden Users</h3>
                    <p className="dashboard-stat-number">
                        {dashboardStats.hiddenUsers}
                    </p>
                </div>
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
