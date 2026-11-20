<<<<<<< HEAD
import { NavLink } from 'react-router-dom'
import '../styles/Navbar.css'
=======
// src/components/Navbar.jsx
import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";

import { useAuth } from "../contexts/AuthContext";
import { useWorkspace } from "../contexts/WorkspaceContext";

import "../styles/Navbar.css";
>>>>>>> 87b3ac16ad962b058ffb817b46bd52e1cefc8ed1

const navigationGroups = [
    {
        label: "MAIN MENU",
        items: [
            { name: "Dashboard", path: "/", icon: "▦" },
            { name: "Comments", path: "/comments", icon: "💬" },
            { name: "Videos", path: "/videos", icon: "▶" },
            { name: "Channels", path: "/channels", icon: "▣" },
        ],
    },
    {
        label: "MANAGEMENT",
        items: [
            { name: "Moderators", path: "/moderators", icon: "♙" },
            { name: "Settings", path: "/profile", icon: "⚙" },
        ],
    },
<<<<<<< HEAD
    {
        label: 'DEVELOPMENT',
        items: [
            { name: 'Test Bench', path: '/test', icon: '🧪' },
        ],
    },
]
=======
];
>>>>>>> 87b3ac16ad962b058ffb817b46bd52e1cefc8ed1

function Navbar({ sidebarCollapsed, toggleSidebar }) {
    const { account, logout } = useAuth();

    const {
        workspaces,
        activeWorkspace,
        selectWorkspace,
        loading: workspacesLoading,
        error: workspaceError,
        refreshWorkspaces,
    } = useWorkspace();

    const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);

    const navigate = useNavigate();

    const username = account?.username || "User";
    const userInitial = username.charAt(0).toUpperCase();

    async function handleLogout() {
        await logout();
        navigate("/login", { replace: true });
    }

    function handleWorkspaceSelect(workspaceId) {
        selectWorkspace(workspaceId);
        setWorkspaceMenuOpen(false);
    }

    return (
        <>
            <header className="topbar">
                <button
                    className="sidebar-toggle"
                    type="button"
                    onClick={toggleSidebar}
                    aria-label={
                        sidebarCollapsed ? "Open sidebar" : "Close sidebar"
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

                    <div className="account-controls">
                        <span className="account-username" title={username}>
                            {username}
                        </span>

                        <NavLink
                            to="/profile"
                            className="profile-button"
                            aria-label="Account settings"
                            title="Account settings"
                        >
                            {userInitial}
                        </NavLink>

                        <button
                            className="logout-button"
                            type="button"
                            onClick={handleLogout}
                        >
                            Log out
                        </button>
                    </div>
                </div>
            </header>

            <aside
                id="app-sidebar"
                className="sidebar"
                aria-label="Main navigation"
            >
                <div className="sidebar-navigation">
                    {navigationGroups.map((group) => (
                        <section className="nav-group" key={group.label}>
                            <p className="nav-group-title">
                                {group.label}
                            </p>

                            {group.items.map((item) => (
                                <NavLink
                                    key={item.path}
                                    to={item.path}
                                    end={item.path === "/"}
                                    className={({ isActive }) =>
                                        `nav-link${isActive ? " active" : ""}`
                                    }
                                    title={sidebarCollapsed ? item.name : undefined}
                                >
                                    <span
                                        className="nav-icon"
                                        aria-hidden="true"
                                    >
                                        {item.icon}
                                    </span>

                                    <span className="nav-link-label">
                                        {item.name}
                                    </span>
                                </NavLink>
                            ))}
                        </section>
                    ))}
                </div>

                <div className="workspace-selector">
                    <button
                        type="button"
                        className="workspace-selector-button"
                        onClick={() =>
                            setWorkspaceMenuOpen((open) => !open)
                        }
                        aria-expanded={workspaceMenuOpen}
                        aria-haspopup="listbox"
                        title={
                            sidebarCollapsed
                                ? activeWorkspace?.name || "Workspace"
                                : undefined
                        }
                    >
                        <span className="workspace-icon" aria-hidden="true">
                            {activeWorkspace?.name?.charAt(0).toUpperCase() || "W"}
                        </span>

                        <span className="workspace-selector-text">
                            <span className="workspace-selector-label">
                                WORKSPACE
                            </span>

                            <span className="workspace-selector-name">
                                {workspacesLoading
                                    ? "Loading..."
                                    : activeWorkspace?.name || "No workspace"}
                            </span>
                        </span>

                        <span className="workspace-selector-arrow">
                            {workspaceMenuOpen ? "⌃" : "⌄"}
                        </span>
                    </button>

                    {workspaceMenuOpen && (
                        <div
                            className="workspace-dropdown"
                            role="listbox"
                            aria-label="Select workspace"
                        >
                            {workspaceError ? (
                                <div className="workspace-dropdown-message">
                                    <span>{workspaceError}</span>
                                    <button
                                        type="button"
                                        onClick={refreshWorkspaces}
                                    >
                                        Retry
                                    </button>
                                </div>
                            ) : workspacesLoading ? (
                                <div className="workspace-dropdown-message">
                                    Loading workspaces...
                                </div>
                            ) : workspaces.length === 0 ? (
                                <div className="workspace-dropdown-message">
                                    No workspaces available.
                                </div>
                            ) : (
                                workspaces.map((workspace) => (
                                    <button
                                        key={workspace.id}
                                        type="button"
                                        role="option"
                                        aria-selected={
                                            workspace.id === activeWorkspace?.id
                                        }
                                        className={`workspace-option${workspace.id === activeWorkspace?.id
                                                ? " active"
                                                : ""
                                            }`}
                                        onClick={() =>
                                            handleWorkspaceSelect(workspace.id)
                                        }
                                    >
                                        <span className="workspace-option-icon">
                                            {workspace.name
                                                .charAt(0)
                                                .toUpperCase()}
                                        </span>

                                        <span className="workspace-option-name">
                                            {workspace.name}
                                        </span>

                                        {workspace.id === activeWorkspace?.id && (
                                            <span className="workspace-option-check">
                                                ✓
                                            </span>
                                        )}
                                    </button>
                                ))
                            )}
                        </div>
                    )}
                </div>
            </aside>
        </>
    );
}

<<<<<<< HEAD
export default Navbar
=======
export default Navbar;
>>>>>>> 87b3ac16ad962b058ffb817b46bd52e1cefc8ed1
