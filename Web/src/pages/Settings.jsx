import { useState } from "react";
import { useTheme } from "../contexts/ThemeContext";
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

function Settings() {
    const { theme, setTheme } = useTheme();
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
