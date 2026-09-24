import "../styles/style.css";
function Dashboard() {
    return (
        <div className="dashboard">
            <section className="dashboard-hero">
                <h1>YouTube Moderation Tool</h1>

                <p>
                    A centralized application for searching, reviewing, and
                    moderating YouTube comments.
                </p>
            </section>

            <section className="dashboard-content">
                <h2>What is this application?</h2>

                <p>
                    This project is designed to make YouTube comment
                    moderation easier by providing tools for finding comments,
                    viewing channels and users, and taking moderation actions
                    from a single interface.
                </p>

                <p>
                    The application is currently under development. Features
                    such as comment querying, channel management, user
                    profiles, and moderation tools will be added as the project
                    develops.
                </p>
            </section>
        </div>
    )
}

export default Dashboard