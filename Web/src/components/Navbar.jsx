
// src/components/Navbar.jsx
import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";

import { useAuth } from "../contexts/AuthContext";
import { useNotification } from "../hooks/useNotification";
import { useWorkspace } from "../contexts/WorkspaceContext";

import "../styles/Navbar.css";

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
            { name: "Moderation Log", path: "/moderation-log", icon: "📜" },
            { name: "Settings", path: "/settings", icon: "⚙" },
        ],
    },
];

function formatNotificationTime(timestamp) {
    const elapsed = Math.max(0, Date.now() - timestamp);
    const minutes = Math.floor(elapsed / 60_000);
    const hours = Math.floor(elapsed / 3_600_000);

    if (elapsed < 60_000) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;

    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(new Date(timestamp));
}

function Navbar({ sidebarCollapsed, toggleSidebar }) {
    const { account, logout } = useAuth();

    const {
        notifications,
        unreadCount,
        markNotificationRead,
        markAllNotificationsRead,
        clearNotifications
    } = useNotification();

    const {
        workspaces,
        activeWorkspace,
        selectWorkspace,
        loading: workspacesLoading,
        error: workspaceError,
        refreshWorkspaces,
    } = useWorkspace();

    const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
    const [notificationsOpen, setNotificationsOpen] = useState(false);
    const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);

    const notificationMenuRef = useRef(null);
    const notificationButtonRef = useRef(null);

    const navigate = useNavigate();

    const username = account?.username || "User";
    const userInitial = username.charAt(0).toUpperCase();

    async function handleLogout() {
        clearNotifications();
        await logout();
        navigate("/login", { replace: true });
    }

    function handleWorkspaceSelect(workspaceId) {
        selectWorkspace(workspaceId);
        setWorkspaceMenuOpen(false);
    }

    // Close logout confirmation with Escape
    useEffect(() => {
        if (!logoutConfirmationOpen) return undefined;

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                setLogoutConfirmationOpen(false);
            }
        }

        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [logoutConfirmationOpen]);

    // Handle notification dropdown interactions
    useEffect(() => {
        if (!notificationsOpen) return undefined;

        function handlePointerDown(event) {
            if (!notificationMenuRef.current?.contains(event.target)) {
                setNotificationsOpen(false);
            }
        }

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                setNotificationsOpen(false);
                notificationButtonRef.current?.focus();
            }
        }

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [notificationsOpen]);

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
                        src={logoWhite}
                        alt="ChannelSide"
                        className="brand-logo"
                    />
                    <span className="brand-name">ChannelSide</span>
                </NavLink>

                <div className="topbar-actions">
                    <div
                        className="notification-menu"
                        ref={notificationMenuRef}
                    >
                        <button
                            ref={notificationButtonRef}
                            className="topbar-icon notification-toggle"
                            type="button"
                            onClick={() =>
                                setNotificationsOpen((open) => !open)
                            }
                            aria-label={
                                unreadCount > 0
                                    ? `Notifications, ${unreadCount} unread`
                                    : "Notifications"
                            }
                            title="Notifications"
                            aria-expanded={notificationsOpen}
                            aria-haspopup="dialog"
                            aria-controls="notification-dropdown"
                        >
                            <img
                                src={bellIcon}
                                alt=""
                                className="Notification-Bell-Icon"
                            />

                            {unreadCount > 0 && (
                                <span
                                    className="notification-badge"
                                    aria-hidden="true"
                                >
                                    {unreadCount > 99 ? "99+" : unreadCount}
                                </span>
                            )}
                        </button>

                        {notificationsOpen && (
                            <section
                                className="notification-dropdown"
                                id="notification-dropdown"
                                role="dialog"
                                aria-label="Notifications"
                            >
                                <div className="notification-dropdown-header">
                                    <div>
                                        <h2>Notifications</h2>
                                        <p>
                                            {unreadCount === 0
                                                ? "You're all caught up"
                                                : `${unreadCount} unread`}
                                        </p>
                                    </div>

                                    <div className="notification-dropdown-actions">
                                        <button
                                            type="button"
                                            onClick={markAllNotificationsRead}
                                            disabled={unreadCount === 0}
                                        >
                                            Mark all read
                                        </button>

                                        <button
                                            type="button"
                                            onClick={clearNotifications}
                                            disabled={notifications.length === 0}
                                        >
                                            Clear all
                                        </button>
                                    </div>
                                </div>

                                {notifications.length === 0 ? (
                                    <p className="notification-empty-state">
                                        New activity will show up here.
                                    </p>
                                ) : (
                                    <ul className="notification-list">
                                        {notifications.map((notification) => (
                                            <li
                                                key={notification.id}
                                                className={`notification-item${
                                                    notification.read
                                                        ? " read"
                                                        : " unread"
                                                }`}
                                            >
                                                <button
                                                    type="button"
                                                    className="notification-entry"
                                                    onClick={() =>
                                                        markNotificationRead(
                                                            notification.id
                                                        )
                                                    }
                                                >
                                                    <span
                                                        className={`notification-status-dot severity-${notification.severity}`}
                                                        aria-hidden="true"
                                                    />

                                                    <span className="notification-entry-copy">
                                                        <span className="notification-message">
                                                            {notification.message}
                                                        </span>

                                                        <time
                                                            className="notification-time"
                                                            dateTime={new Date(
                                                                notification.createdAt
                                                            ).toISOString()}
                                                        >
                                                            {formatNotificationTime(
                                                                notification.createdAt
                                                            )}
                                                        </time>
                                                    </span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </section>
                        )}
                    </div>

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
                            onClick={() => setLogoutConfirmationOpen(true)}
                            aria-haspopup="dialog"
                            aria-expanded={logoutConfirmationOpen}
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
                                        onClick={() => refreshWorkspaces()}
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
                                        className={`workspace-option${
                                            workspace.id === activeWorkspace?.id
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

                            <button
                                type="button"
                                className="workspace-option workspace-option--join"
                                onClick={() => {
                                    setWorkspaceMenuOpen(false);
                                    navigate("/invitations/join");
                                }}
                            >
                                <span className="workspace-option-icon">+</span>
                                <span className="workspace-option-name">
                                    Join workspace with code
                                </span>
                            </button>
                        </div>
                    )}
                </div>
            </aside>

            {/* Logout confirmation modal */}
            {logoutConfirmationOpen && (
                <div
                    className="logout-confirmation-overlay"
                    onClick={() => setLogoutConfirmationOpen(false)}
                >
                    <section
                        className="logout-confirmation-dialog"
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="logout-confirmation-title"
                        aria-describedby="logout-confirmation-description"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <h2 id="logout-confirmation-title">
                            Log out?
                        </h2>

                        <p id="logout-confirmation-description">
                            You are about to log out of your ChannelSide account.
                        </p>

                        <p className="logout-confirmation-warning">
                            You will need to sign in again to access your
                            moderation workspace.
                        </p>

                        <div className="logout-confirmation-actions">
                            <button
                                type="button"
                                className="logout-confirmation-cancel"
                                onClick={() => setLogoutConfirmationOpen(false)}
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                className="logout-confirmation-danger"
                                onClick={handleLogout}
                            >
                                Log out
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </>
    );
}

export default Navbar;
import logoWhite from "../assets/logo-white.png";
import bellIcon from "../assets/bell.png";
