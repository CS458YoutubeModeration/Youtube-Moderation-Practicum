// src/pages/UserProfile.jsx
// The signed-in user's profile: their account details and the
// workspaces they belong to. Uses the dashboard's card styles.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../contexts/AuthContext";
import {
    deletePersonalYoutubeApiKey,
    getPersonalYoutubeApiKeyStatus,
    setPersonalYoutubeApiKey,
} from "../api/auth";
import { useWorkspace } from "../contexts/WorkspaceContext";
import "../styles/style.css";
import "../styles/Dashboard.css";
import "../styles/UserProfile.css";

const MIN_PASSWORD_LENGTH = 12;

// FastAPI returns a string for most errors and a list for validation errors.
function errorMessage(err, fallback) {
    const detail = err.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail[0]?.msg) {
        return detail[0].msg.replace(/^Value error, /, "");
    }
    return fallback;
}

function FormMessage({ message }) {
    if (!message) return null;

    return (
        <p
            className={`profile-form-message${message.error ? " is-error" : ""}`}
            role={message.error ? "alert" : "status"}
        >
            {message.text}
        </p>
    );
}

function UsernameForm() {
    const { account, changeUsername } = useAuth();
    const [username, setUsername] = useState(account?.username ?? "");
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        setUsername(account?.username ?? "");
    }, [account?.username]);

    const trimmed = username.trim();
    const unchanged = trimmed === account?.username;

    async function handleSubmit(event) {
        event.preventDefault();
        if (unchanged) return;

        if (trimmed.length < 3) {
            setMessage({
                error: true,
                text: "Usernames must be at least 3 characters.",
            });
            return;
        }

        setSaving(true);
        setMessage(null);

        try {
            await changeUsername(trimmed);
            setMessage({ error: false, text: "Username updated." });
        } catch (err) {
            setMessage({
                error: true,
                text: errorMessage(err, "Could not update your username."),
            });
        } finally {
            setSaving(false);
        }
    }

    return (
        <form className="dashboard-card profile-form" onSubmit={handleSubmit}>
            <h3>Username</h3>
            <p className="profile-form-hint">
                Shown to other members of your workspaces. 3 to 50 characters.
            </p>

            <label className="profile-field">
                <span>New username</span>
                <input
                    type="text"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    minLength={3}
                    maxLength={50}
                    autoComplete="username"
                    disabled={saving}
                    required
                />
            </label>

            <FormMessage message={message} />

            <button
                type="submit"
                className="button-primary profile-form-submit"
                disabled={saving || unchanged || !trimmed}
            >
                {saving ? "Saving..." : "Change username"}
            </button>
        </form>
    );
}

function PasswordForm() {
    const { changePassword } = useAuth();
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);

    async function handleSubmit(event) {
        event.preventDefault();

        if (newPassword.length < MIN_PASSWORD_LENGTH) {
            setMessage({
                error: true,
                text: `Your new password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
            });
            return;
        }

        if (newPassword !== confirmPassword) {
            setMessage({
                error: true,
                text: "The new passwords do not match.",
            });
            return;
        }

        setSaving(true);
        setMessage(null);

        try {
            await changePassword(currentPassword, newPassword);
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setMessage({
                error: false,
                text: "Password changed. Other devices have been signed out.",
            });
        } catch (err) {
            setMessage({
                error: true,
                text: errorMessage(err, "Could not change your password."),
            });
        } finally {
            setSaving(false);
        }
    }

    return (
        <form className="dashboard-card profile-form" onSubmit={handleSubmit}>
            <h3>Password</h3>
            <p className="profile-form-hint">
                Enter your current password to confirm it&apos;s you. Changing
                it signs you out on every other device.
            </p>

            <label className="profile-field">
                <span>Current password</span>
                <input
                    type="password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    autoComplete="current-password"
                    maxLength={128}
                    disabled={saving}
                    required
                />
            </label>

            <label className="profile-field">
                <span>New password</span>
                <input
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={128}
                    disabled={saving}
                    required
                />
            </label>

            <label className="profile-field">
                <span>Confirm new password</span>
                <input
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    autoComplete="new-password"
                    maxLength={128}
                    disabled={saving}
                    required
                />
            </label>

            <FormMessage message={message} />

            <button
                type="submit"
                className="button-primary profile-form-submit"
                disabled={
                    saving ||
                    !currentPassword ||
                    !newPassword ||
                    !confirmPassword
                }
            >
                {saving ? "Saving..." : "Change password"}
            </button>
        </form>
    );
}

function PersonalApiKeyForm() {
    const [keyStatus, setKeyStatus] = useState(null);
    const [newKey, setNewKey] = useState("");
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        let cancelled = false;

        getPersonalYoutubeApiKeyStatus()
            .then((status) => {
                if (!cancelled) setKeyStatus(status);
            })
            .catch(() => {
                if (!cancelled) {
                    setMessage({
                        error: true,
                        text: "Could not load your personal API key status.",
                    });
                }
            });

        return () => {
            cancelled = true;
        };
    }, []);

    async function runAction(action, successText) {
        setSaving(true);
        setMessage(null);

        try {
            setKeyStatus(await action());
            setNewKey("");
            setMessage({ error: false, text: successText });
        } catch (err) {
            setMessage({
                error: true,
                text: errorMessage(err, "Something went wrong."),
            });
        } finally {
            setSaving(false);
        }
    }

    function handleSave(event) {
        event.preventDefault();
        if (!newKey.trim()) return;

        runAction(
            () => setPersonalYoutubeApiKey(newKey.trim()),
            "Personal API key saved."
        );
    }

    function handleRemove() {
        runAction(
            () => deletePersonalYoutubeApiKey(),
            "Personal API key removed."
        );
    }

    let statusText = "Loading...";
    if (keyStatus?.has_key) {
        statusText = keyStatus.last4
            ? `Key saved (ends in ${keyStatus.last4})`
            : "Key saved";
    } else if (keyStatus) {
        statusText = "No personal key saved.";
    }

    return (
        <form className="dashboard-card profile-form" onSubmit={handleSave}>
            <h3>Personal YouTube API Key</h3>
            <p className="profile-form-hint">
                Your own YouTube Data API key. For scans and channels you add
                yourself, it is the last key tried, after the workspace key,
                any shared backup keys and the server default have all run out
                of daily quota. In{" "}
                <Link to="/settings">Settings</Link> you can choose, for each
                workspace, to share it as a backup for everyone&apos;s scans
                or to never use it there at all.
            </p>

            <p className="profile-key-status">{statusText}</p>

            <label className="profile-field">
                <span>
                    {keyStatus?.has_key ? "Replace key" : "API key"}
                </span>
                <input
                    type="password"
                    value={newKey}
                    onChange={(event) => setNewKey(event.target.value)}
                    placeholder={
                        keyStatus?.has_key
                            ? "Enter a new key to replace it"
                            : "Paste your YouTube API key"
                    }
                    autoComplete="off"
                    maxLength={200}
                    disabled={saving}
                />
            </label>

            <FormMessage message={message} />

            <div className="profile-form-actions">
                <button
                    type="submit"
                    className="button-primary"
                    disabled={saving || !newKey.trim()}
                >
                    {saving ? "Saving..." : "Save key"}
                </button>
                {keyStatus?.has_key && (
                    <button
                        type="button"
                        className="button-secondary"
                        onClick={handleRemove}
                        disabled={saving}
                    >
                        Remove
                    </button>
                )}
            </div>
        </form>
    );
}

function UserProfile() {
    const navigate = useNavigate();
    const { account } = useAuth();
    const {
        workspaces,
        activeWorkspaceId,
        selectWorkspace,
        refreshWorkspaces,
        loading,
        error,
    } = useWorkspace();

    function openWorkspace(workspaceId) {
        selectWorkspace(workspaceId);
        navigate("/");
    }

    // Owned workspaces first, then by name.
    const sortedWorkspaces = [...workspaces].sort((a, b) => {
        if (a.role !== b.role) return a.role === "owner" ? -1 : 1;
        return a.name.localeCompare(b.name);
    });

    return (
        <div className="dashboard profile">
            <section className="dashboard-header">
                <h1>Profile</h1>
                <p>Your account and the workspaces you belong to.</p>
            </section>

            <section className="dashboard-card profile-account">
                <div className="profile-avatar" aria-hidden="true">
                    {account?.username?.charAt(0).toUpperCase() || "?"}
                </div>
                <div className="profile-account-details">
                    <h3>{account?.username}</h3>
                    <p>{account?.email}</p>
                </div>
            </section>

            <section className="dashboard-section">
                <h2>Account Settings</h2>
                <div className="profile-forms">
                    <UsernameForm />
                    <PasswordForm />
                </div>
            </section>

            <section className="dashboard-section">
                <h2>YouTube API Key</h2>
                <PersonalApiKeyForm />
            </section>

            <section className="dashboard-section">
                <h2>
                    My Workspaces
                    {!loading && !error && (
                        <span className="profile-count">
                            {workspaces.length}
                        </span>
                    )}
                </h2>

                {loading ? (
                    <div className="dashboard-card profile-message">
                        Loading workspaces...
                    </div>
                ) : error ? (
                    <div className="dashboard-card profile-message" role="alert">
                        <p>Could not load your workspaces.</p>
                        <button
                            type="button"
                            className="button-secondary"
                            onClick={() => refreshWorkspaces()}
                        >
                            Retry
                        </button>
                    </div>
                ) : workspaces.length === 0 ? (
                    <div className="dashboard-card profile-message">
                        <p>You are not a member of any workspaces yet.</p>
                        <button
                            type="button"
                            className="button-secondary"
                            onClick={() => navigate("/invitations/join")}
                        >
                            Join a workspace with a code
                        </button>
                    </div>
                ) : (
                    <div className="profile-workspaces">
                        {sortedWorkspaces.map((workspace) => {
                            const isActive = workspace.id === activeWorkspaceId;

                            return (
                                <button
                                    key={workspace.id}
                                    type="button"
                                    className={`dashboard-card dashboard-card--clickable profile-workspace${
                                        isActive ? " is-active" : ""
                                    }`}
                                    onClick={() => openWorkspace(workspace.id)}
                                    aria-current={isActive ? "true" : undefined}
                                >
                                    <div className="profile-workspace-top">
                                        <span
                                            className="profile-workspace-icon"
                                            aria-hidden="true"
                                        >
                                            {workspace.name.charAt(0).toUpperCase()}
                                        </span>
                                        <span
                                            className={`profile-role profile-role--${workspace.role}`}
                                        >
                                            {workspace.role === "owner"
                                                ? "Owner"
                                                : "Moderator"}
                                        </span>
                                    </div>

                                    <h3>{workspace.name}</h3>
                                    <p className="profile-workspace-meta">
                                        Created{" "}
                                        {new Date(
                                            workspace.created_at
                                        ).toLocaleDateString()}
                                    </p>

                                    <span className="dashboard-card-link">
                                        {isActive ? "Current workspace" : "Open"}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </section>
        </div>
    );
}

export default UserProfile;
