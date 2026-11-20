import { NavLink } from 'react-router-dom'
import '../styles/Navbar.css'

const navigationGroups = [
    {
        label: 'MAIN MENU',
        items: [
            { name: 'Dashboard', path: '/', icon: '▦' },
            { name: 'Comments', path: '/comments', icon: '💬' },
            { name: 'Videos', path: '/videos', icon: '▶' },
            { name: 'Channels', path: '/channels', icon: '▣' },
        ],
    },
    {
        label: 'MANAGEMENT',
        items: [
            { name: 'Moderators', path: '/users', icon: '♙' },
            { name: 'Settings', path: '/profile', icon: '⚙' },
        ],
    },
    {
        label: 'DEVELOPMENT',
        items: [
            { name: 'Test Bench', path: '/test', icon: '🧪' },
        ],
    },
]

function Navbar({ sidebarCollapsed, toggleSidebar }) {
    return (
        <>
            <header className="topbar">
                <button
                    className="sidebar-toggle"
                    type="button"
                    onClick={toggleSidebar}
                    aria-label={
                        sidebarCollapsed ? 'Open sidebar' : 'Close sidebar'
                    }
                    aria-expanded={!sidebarCollapsed}
                    aria-controls="app-sidebar"
                >
                    ☰
                </button>

                <NavLink to="/" className="brand">
                    <img
                        src="/src/assets/logo-white.png"
                        alt="ChannelSide"
                        className="brand-logo"
                    />
                    <span className="brand-name">ChannelSide</span>
                </NavLink>

                <div className="topbar-actions">
                    <button
                        className="topbar-icon"
                        type="button"
                        aria-label="Notifications"
                        title="Notifications"
                    >
                        <img
                            src="/src/assets/bell.png"
                            alt=""
                            className="Notification-Bell-Icon"
                        />
                    </button>

                    <NavLink
                        to="/channels"
                        className="profile-button"
                        aria-label="Profile"
                        title="Profile"
                    >
                        U
                    </NavLink>
                </div>
            </header>

            <aside
                id="app-sidebar"
                className="sidebar"
                aria-label="Main navigation"
            >
                {navigationGroups.map((group) => (
                    <section className="nav-group" key={group.label}>
                        <p className="nav-group-title">{group.label}</p>

                        {group.items.map((item) => (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                end={item.path === '/'}
                                className={({ isActive }) =>
                                    `nav-link${isActive ? ' active' : ''}`
                                }
                            >
                                <span className="nav-icon" aria-hidden="true">
                                    {item.icon}
                                </span>
                                <span>{item.name}</span>
                            </NavLink>
                        ))}
                    </section>
                ))}
                
            </aside>
        </>
    )
}

export default Navbar