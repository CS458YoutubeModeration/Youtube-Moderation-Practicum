import { useEffect, useState } from "react";
import { useTheme } from "../contexts/ThemeContext";
import { useWorkspace } from "../contexts/WorkspaceContext";
import {
    deleteYoutubeApiKey,
    getYoutubeApiKeyStatus,
    setYoutubeApiKey,
    setYoutubeApiKeySharing,
} from "../api/workspaces";
import {
    deletePersonalYoutubeApiKey,
    getPersonalYoutubeApiKeyStatus,
    setPersonalYoutubeApiKey,
} from "../api/auth";
import "../styles/Settings.css";

const frequencyOptions = [
    { value: "5 minutes", label: "Every 5 minutes" },
    { value: "15 minutes", label: "Every 15 minutes" },
    { value: "30 minutes", label: "Every 30 minutes" },
    { value: "1 hour", label: "Every hour" },
    { value: "6 hours", label: "Every 6 hours" },
    { value: "12 hours", label: "Every 12 hours" },
    { value: "24 hours", label: "Every 24 hours" },
    { value: "custom", label: "Custom" }
];

function FrequencyControl({ value, onChange, customValue, onCustomChange, customUnit, onUnitChange, id, disabled = false }) {
    return (
        <div className="settings-frequency">
            <label htmlFor={`frequency-${id}`}>Scan Frequency</label>

            <select
                id={`frequency-${id}`}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                disabled={disabled}
            >
                {frequencyOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>

            {value === "custom" && (
                <div className="settings-custom-frequency">
                    <input
                        type="number"
                        min="1"
                        value={customValue}
                        onChange={(event) => onCustomChange(event.target.value)}
                        aria-label="Custom scan interval"
                        disabled={disabled}
                    />

                    <select
                        value={customUnit}
                        onChange={(event) => onUnitChange(event.target.value)}
                        aria-label="Custom scan interval unit"
                        disabled={disabled}
                    >
                        <option value="minutes">Minutes</option>
                        <option value="hours">Hours</option>
                        <option value="days">Days</option>
                    </select>
                </div>
            )}
        </div>
    );
}

function ScanScope({ title, value, onChange, disabled = false }) {
    return (
        <div className="settings-scope">
            <span>{title}</span>

            <div className="settings-scope-options">
                <label>
                    <input
                        type="radio"
                        name={`${title}-scope`}
                        value="new"
                        checked={value === "new"}
                        onChange={() => onChange("new")}
                        disabled={disabled}
                    />
                    New
                </label>

                <label>
                    <input
                        type="radio"
                        name={`${title}-scope`}
                        value="all"
                        checked={value === "all"}
                        onChange={() => onChange("all")}
                        disabled={disabled}
                    />
                    All
                </label>
            </div>
        </div>
    );
}

function ScanToggle({ checked, onChange, label }) {
    return (
        <div className="settings-toggle">
            <span>{label}</span>
            <button
                type="button"
                className={`settings-toggle-button ${checked ? "button-primary" : "button-secondary"}`}
                aria-pressed={checked}
                onClick={() => onChange(!checked)}
            >
                {checked ? "On" : "Off"}
            </button>
        </div>
    );
}

function YoutubeApiKeySection({ personalKeyVersion = 0 }) {
    const { activeWorkspace, activeWorkspaceId } = useWorkspace();
    const isOwner = activeWorkspace?.role === "owner";

    const [keyStatus, setKeyStatus] = useState(null);
    const [newKey, setNewKey] = useState("");
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        setKeyStatus(null);
        setMessage(null);
        setNewKey("");
    }, [activeWorkspaceId]);

    // Also reloads when the personal key changes, since that decides
    // whether it can be shared.
    useEffect(() => {
        if (!activeWorkspaceId) {
            return;
        }

        let cancelled = false;

        getYoutubeApiKeyStatus(activeWorkspaceId)
            .then((status) => {
                if (!cancelled) setKeyStatus(status);
            })
            .catch(() => {
                if (!cancelled) {
                    setMessage({
                        error: true,
                        text: "Could not load the API key status.",
                    });
                }
            });

        return () => {
            cancelled = true;
        };
    }, [activeWorkspaceId, personalKeyVersion]);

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
                text: err.response?.data?.detail || "Something went wrong.",
            });
        } finally {
            setSaving(false);
        }
    }

    function handleSave(event) {
        event.preventDefault();
        if (!newKey.trim()) return;

        runAction(
            () => setYoutubeApiKey(activeWorkspaceId, newKey.trim()),
            "API key saved."
        );
    }

    function handleRemove() {
        runAction(
            () => deleteYoutubeApiKey(activeWorkspaceId),
            "API key removed."
        );
    }

    function handleSharingChange(enabled) {
        runAction(
            () => setYoutubeApiKeySharing(activeWorkspaceId, enabled),
            enabled
                ? "Your personal key will be used as a backup for this workspace."
                : "Your personal key will no longer be used for this workspace."
        );
    }

    const backupCount = keyStatus?.backup_key_count ?? 0;

    let statusText = "Loading...";
    if (keyStatus?.has_key) {
        statusText = keyStatus.last4
            ? `Key set (ends in ${keyStatus.last4})`
            : "Key set";
    } else if (keyStatus?.using_fallback) {
        statusText = "No key set. Using the server default.";
    } else if (keyStatus) {
        statusText = "No key set. Scans will not run until one is added.";
    }

    return (
        <section className="settings-section">
            <h2>YouTube API Key</h2>
            <p className="settings-description">
                The YouTube Data API key this workspace uses for adding
                channels and scanning.
            </p>

            <div className="settings-row settings-api-key">
                <div className="settings-row-info">
                    <h3>{activeWorkspace?.name ?? "Workspace"}</h3>
                    <p>{statusText}</p>
                </div>

                {isOwner ? (
                    <form className="settings-api-key-form" onSubmit={handleSave}>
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
                            aria-label="YouTube API key"
                            disabled={saving}
                        />
                        <button
                            type="submit"
                            className="button-primary"
                            disabled={saving || !newKey.trim()}
                        >
                            {saving ? "Saving..." : "Save"}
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
                    </form>
                ) : (
                    <p className="settings-api-key-message">
                        Only the workspace owner can change the API key.
                    </p>
                )}

                {message && (
                    <p
                        className={`settings-api-key-message${message.error ? " is-error" : ""}`}
                        role={message.error ? "alert" : "status"}
                    >
                        {message.text}
                    </p>
                )}
            </div>

            <div className="settings-row settings-api-key">
                <div className="settings-row-info">
                    <h3>Backup keys</h3>
                    <p>
                        {keyStatus
                            ? backupCount === 0
                                ? "No members share a backup key with this workspace."
                                : `${backupCount} member${backupCount === 1 ? " shares a" : "s share"} backup key${backupCount === 1 ? "" : "s"} with this workspace.`
                            : "Loading..."}{" "}
                        Backup keys are used only when the workspace key runs
                        out of daily quota.
                    </p>
                </div>

                {keyStatus && (
                    <label className="settings-api-key-sharing">
                        <input
                            type="checkbox"
                            checked={keyStatus.sharing_personal_key}
                            onChange={(event) =>
                                handleSharingChange(event.target.checked)
                            }
                            disabled={
                                saving ||
                                (!keyStatus.has_personal_key &&
                                    !keyStatus.sharing_personal_key)
                            }
                        />
                        <span>
                            Use my personal key as a backup for this workspace
                            {!keyStatus.has_personal_key &&
                                " (save a personal key below first)"}
                        </span>
                    </label>
                )}
            </div>
        </section>
    );
}

function PersonalApiKeySection({ onChange }) {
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
            onChange?.();
        } catch (err) {
            setMessage({
                error: true,
                text: err.response?.data?.detail || "Something went wrong.",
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
            ? `Key set (ends in ${keyStatus.last4})`
            : "Key set";
    } else if (keyStatus) {
        statusText = "No personal key saved.";
    }

    return (
        <section className="settings-section">
            <h2>Personal YouTube API Key</h2>
            <p className="settings-description">
                Your own YouTube Data API key. It is never used unless you
                turn on sharing for a workspace above, and then only after
                that workspace's key runs out of daily quota. Its quota is
                used by scans that anyone in that workspace starts.
            </p>

            <div className="settings-row settings-api-key">
                <div className="settings-row-info">
                    <h3>Your key</h3>
                    <p>{statusText}</p>
                </div>

                <form className="settings-api-key-form" onSubmit={handleSave}>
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
                        aria-label="Personal YouTube API key"
                        disabled={saving}
                    />
                    <button
                        type="submit"
                        className="button-primary"
                        disabled={saving || !newKey.trim()}
                    >
                        {saving ? "Saving..." : "Save"}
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
                </form>

                {message && (
                    <p
                        className={`settings-api-key-message${message.error ? " is-error" : ""}`}
                        role={message.error ? "alert" : "status"}
                    >
                        {message.text}
                    </p>
                )}
            </div>
        </section>
    );
}

function Settings() {
    const { theme, setTheme } = useTheme();
    const [personalKeyVersion, setPersonalKeyVersion] = useState(0);
    const [advancedScanning, setAdvancedScanning] = useState(false);

    const [simpleAutoScanning, setSimpleAutoScanning] = useState(true);

    const [advancedAutoScanning, setAdvancedAutoScanning] = useState({
        comments: true,
        videos: true,
        channelInfo: true
    });

    const updateAdvancedAutoScanning = (category, enabled) => {
        setAdvancedAutoScanning((previous) => ({
            ...previous,
            [category]: enabled
        }));
    };

    const [scanScopes, setScanScopes] = useState({
        comments: "new",
        videos: "all"
    });

    const [simpleFrequency, setSimpleFrequency] = useState("24 hours");
    const [simpleCustom, setSimpleCustom] = useState({
        value: "30",
        unit: "minutes"
    });

    const [advancedFrequencies, setAdvancedFrequencies] = useState({
        comments: "24 hours",
        videos: "24 hours",
        channelInfo: "24 hours"
    });

    const [advancedCustom, setAdvancedCustom] = useState({
        comments: { value: "30", unit: "minutes" },
        videos: { value: "30", unit: "minutes" },
        channelInfo: { value: "30", unit: "minutes" }
    });

    const updateScope = (category, value) => {
        setScanScopes((previous) => ({
            ...previous,
            [category]: value
        }));
    };

    const updateAdvancedFrequency = (category, value) => {
        setAdvancedFrequencies((previous) => ({
            ...previous,
            [category]: value
        }));
    };

    const updateCustomFrequency = (category, setting, value) => {
        setAdvancedCustom((previous) => ({
            ...previous,
            [category]: {
                ...previous[category],
                [setting]: value
            }
        }));
    };

    const updateSimpleCustom = (setting, value) => {
        setSimpleCustom((previous) => ({
            ...previous,
            [setting]: value
        }));
    };

    const scanOptions = [
        {
            id: "comments",
            title: "Comments",
            description: "Scan and refresh comments on your channels."
        },
        {
            id: "videos",
            title: "Videos",
            description: "Discover new videos and refresh video information."
        },
        {
            id: "channelInfo",
            title: "Channel Information",
            description: "Refresh channel details and statistics."
        }
    ];

    return (
        <main className="settings-page">
            <header className="settings-header">
                <h1>Settings</h1>
                <p>Manage your workspace preferences and scanning behavior.</p>
            </header>

            {/* Appearance */}
            <section className="settings-section">
                <h2>Appearance</h2>
                <p className="settings-description">
                    Customize how ChannelSide looks.
                </p>

                <div className="settings-row">
                    <div className="settings-row-info">
                        <h3>Theme</h3>
                        <p>Choose your preferred appearance.</p>
                    </div>

                    <select
                        value={theme}
                        onChange={(event) => setTheme(event.target.value)}
                    >
                        <option value="system">System Default</option>
                        <option value="light">Light</option>
                        <option value="dark">Dark</option>
                    </select>
                </div>
            </section>

            <YoutubeApiKeySection personalKeyVersion={personalKeyVersion} />
            <PersonalApiKeySection
                onChange={() => setPersonalKeyVersion((version) => version + 1)}
            />

            {/* Scanning */}
            <section className="settings-section">
                <h2>Scanning</h2>
                <p className="settings-description">
                    Configure what ChannelSide scans and how often it runs.
                </p>

                <div className="settings-scan-mode">
                    <label className="settings-radio-row">
                        <input
                            type="radio"
                            name="scanMode"
                            checked={!advancedScanning}
                            onChange={() => setAdvancedScanning(false)}
                        />
                        <div>
                            <h3>Scan Everything</h3>
                            <p>
                                Use one schedule for comments, videos, and
                                channel information.
                            </p>
                        </div>
                    </label>

                    <label className="settings-radio-row">
                        <input
                            type="radio"
                            name="scanMode"
                            checked={advancedScanning}
                            onChange={() => setAdvancedScanning(true)}
                        />
                        <div>
                            <h3>Advanced Scanning</h3>
                            <p>
                                Configure a separate schedule for each
                                scanning category.
                            </p>
                        </div>
                    </label>
                </div>

                {!advancedScanning ? (
                    <div className="settings-advanced">
                        <div className="settings-scan-category">
                            <div className="settings-row">
                                <div className="settings-row-info">
                                    <h3>Everything</h3>
                                    <p>
                                        Scan comments, videos, and channel information
                                        using one shared schedule.
                                    </p>
                                </div>

                                <ScanToggle
                                    label="Automatic scanning"
                                    checked={simpleAutoScanning}
                                    onChange={setSimpleAutoScanning}
                                />
                            </div>

                            <FrequencyControl
                                id="everything"
                                value={simpleFrequency}
                                onChange={setSimpleFrequency}
                                customValue={simpleCustom.value}
                                onCustomChange={(value) =>
                                    updateSimpleCustom("value", value)
                                }
                                customUnit={simpleCustom.unit}
                                onUnitChange={(value) =>
                                    updateSimpleCustom("unit", value)
                                }
                                disabled={!simpleAutoScanning}
                            />

                            <ScanScope
                                title="Comments"
                                value={scanScopes.comments}
                                onChange={(value) => updateScope("comments", value)}
                                disabled={!simpleAutoScanning}
                            />

                            <ScanScope
                                title="Videos"
                                value={scanScopes.videos}
                                onChange={(value) => updateScope("videos", value)}
                                disabled={!simpleAutoScanning}
                            />

                            <div className="settings-scope">
                                <span>Channel Information</span>
                                <span className="settings-scope-fixed">
                                    Included when enabled
                                </span>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="settings-advanced">
                        {scanOptions.map((option) => (
                            <div className="settings-scan-category" key={option.id}>
                                <div className="settings-row">
                                    <div className="settings-row-info">
                                        <h3>{option.title}</h3>
                                        <p>{option.description}</p>
                                    </div>

                                    <ScanToggle
                                        label="Automatic scanning"
                                        checked={advancedAutoScanning[option.id]}
                                        onChange={(enabled) =>
                                            updateAdvancedAutoScanning(option.id, enabled)
                                        }
                                    />
                                </div>

                                <FrequencyControl
                                    id={option.id}
                                    value={advancedFrequencies[option.id]}
                                    onChange={(value) =>
                                        updateAdvancedFrequency(option.id, value)
                                    }
                                    customValue={advancedCustom[option.id].value}
                                    onCustomChange={(value) =>
                                        updateCustomFrequency(option.id, "value", value)
                                    }
                                    customUnit={advancedCustom[option.id].unit}
                                    onUnitChange={(value) =>
                                        updateCustomFrequency(option.id, "unit", value)
                                    }
                                    disabled={!advancedAutoScanning[option.id]}
                                />

                                {option.id === "comments" && (
                                    <ScanScope
                                        title="Comments"
                                        value={scanScopes.comments}
                                        onChange={(value) => updateScope("comments", value)}
                                        disabled={!advancedAutoScanning[option.id]}
                                    />
                                )}

                                {option.id === "videos" && (
                                    <ScanScope
                                        title="Videos"
                                        value={scanScopes.videos}
                                        onChange={(value) => updateScope("videos", value)}
                                        disabled={!advancedAutoScanning[option.id]}
                                    />
                                )}
                            </div>
                        ))}

                    </div>
                )}
            </section>
        </main>
    );
}

export default Settings;
