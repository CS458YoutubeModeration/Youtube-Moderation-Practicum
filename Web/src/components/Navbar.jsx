import '../styles/Navbar.css'

function Navbar() {
    return (
        <nav className="navbar">
            <div className="navbar-left">
                <select className="channel-selector" defaultValue="">
                    <option value="" disabled>
                        Select Channel
                    </option>
                    <option value="channel1">Channel 1</option>
                    <option value="channel2">Channel 2</option>
                </select>
            </div>

            <div className="navbar-midLeft">
                <button className="allComments-button" type="button" onClick={() => { window.location.href = '/comments' }}>
                    All Comments
                </button>
            </div>

            <div className="navbar-midRight">
                <button className="moderators-button" type="button">Channel Moderators</button>
            </div>

            <div className="navbar-right">
                <button className="profile-button" type="button">
                    <span className="profile-icon">U</span>
                </button>
            </div>
        </nav>

    )
}

export default Navbar