
import '../styles/UserChannels.css';

// Page for managing the user's channel(s)
function Channels() {
    return (
        <div className="channels-page">

            {/* Page header */}
            <div className="channels-header">

                <div className="channels-header__text">
                    <h1>Welcome to Your Channel Page!</h1>
                    <p>Manage the channels connected to your account.</p>
                </div>

                {/* Channel name */}
                <div className="channels-identity">
                    <p className="channels-identity__label">
                        Channel Name
                    </p>

                    <h2 className="channels-identity__name">
                        My YouTube Channel
                    </h2>
                </div>

                {/* Profile picture */}
                <img
                    src="https://i.redd.it/bgwxf7bec4ob1.png"
                    className="ProfilePic"
                    alt="Profile Picture"
                />

            </div>

            {/* Channel statistics */}
            <div className="channels-stats">

                <div className="channels-stat-card">
                    <p className="channels-stat-label">
                        Subscribers
                    </p>
                    <p className="channels-stat-count">
                        245,467
                    </p>
                </div>

                <div className="channels-stat-card">
                    <p className="channels-stat-label">
                        Videos
                    </p>
                    <p className="channels-stat-count">
                        689
                    </p>
                </div>

                <div className="channels-stat-card">
                    <p className="channels-stat-label">
                        Total Views
                    </p>
                    <p className="channels-stat-count">
                        12.5M
                    </p>
                </div>

            </div>

            {/* Channel management */}
            <div className="channels-main">

                <div className="channels-main__header">
                    <h2>Add or remove a channel</h2>
                    <p>
                        Manage which channels appear in your application.
                    </p>
                </div>

                <button
                    className="addremovebut"
                    type="button"
                >
                    Add/Remove
                </button>

            </div>

        </div>
    );
}

export default Channels;
