// Adding or removing moderators from the application
// modifying their permissions

import "../styles/UserManagement.css";
import { useState } from "react";


function Users() {
    const [moderators, setModerators] = useState([
        { id: 1, name: "Chad Brimmy", username: "@chadbrimmy", role: "Manager" },
        { id: 2, name: "Trey Losoya", username: "@treylosoya", role: "Moderator" },
        { id: 3, name: "Fisher Shew", username: "@fishershew", role: "Moderator" },
        { id: 4, name: "Samantha Brimmy", username: "@samanthabrimmy", role: "Moderator" }
    ]);

    const [search, setSearch] = useState("");
    const [showModal, setShowModal] = useState(false);

    const [newModerator, setNewModerator] = useState({
        name: "",
        username: "",
        role: "Moderator"
    });

    const filteredModerators = moderators.filter((moderator) =>
        `${moderator.name} ${moderator.username}`
            .toLowerCase()
            .includes(search.toLowerCase())
    );

    const handleAddModerator = (e) => {
        e.preventDefault();

        const name = newModerator.name.trim();
        const username = newModerator.username.trim().replace(/^@+/, "");

        if (!name || !username) return;

        const moderator = {
            id: Date.now(),
            name,
            username: `@${username}`,
            role: newModerator.role
        };

        setModerators((prev) => [...prev, moderator]);

        setNewModerator({
            name: "",
            username: "",
            role: "Moderator"
        });

        setShowModal(false);
    };

    return (
        <div className="users">
            <div className="users-header">
                <div>
                    <h1>Moderators</h1>
                    <p>Manage your channel moderators.</p>
                </div>

                <button
                    className="add-moderator-btn"
                    onClick={() => setShowModal(true)}
                >
                    + Add Moderator
                </button>
            </div>

            <div className="users-stats">
                <div className="users-card">
                    <h3>Total Moderators</h3>
                    <p className="users-stat-number">{moderators.length}</p>
                </div>
            </div>

            <div className="users-section">
                <div className="users-section-header">
                    <h2>Moderator List</h2>

                    <input
                        type="text"
                        placeholder="Search moderators..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>

                <div className="moderator-list">
                    {filteredModerators.length > 0 ? (
                        filteredModerators.map((moderator) => (
                            <div className="moderator-row" key={moderator.id}>
                                <div className="moderator-avatar">
                                    {moderator.name.charAt(0).toUpperCase()}
                                </div>

                                <div className="moderator-info">
                                    <span className="moderator-name">
                                        {moderator.name}
                                    </span>
                                    <span className="moderator-username">
                                        {moderator.username}
                                    </span>
                                </div>

                                <span className="moderator-role">
                                    {moderator.role}
                                </span>
                            </div>
                        ))
                    ) : (
                        <p className="no-moderators">
                            No moderators found.
                        </p>
                    )}
                </div>
            </div>

            {showModal && (
                <div
                    className="users-modal-overlay"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget) {
                            setShowModal(false);
                        }
                    }}
                >
                    <div className="users-modal">
                        <div className="users-modal-header">
                            <h2>Add Moderator</h2>
                            <button
                                type="button"
                                className="users-modal-close"
                                onClick={() => setShowModal(false)}
                            >
                                &times;
                            </button>
                        </div>

                        <p>Add a moderator to your channel.</p>

                        <form onSubmit={handleAddModerator}>
                            <label htmlFor="moderator-name">Full Name</label>
                            <input
                                id="moderator-name"
                                type="text"
                                placeholder="Enter name"
                                value={newModerator.name}
                                onChange={(e) =>
                                    setNewModerator({
                                        ...newModerator,
                                        name: e.target.value
                                    })
                                }
                                required
                            />

                            <label htmlFor="moderator-username">
                                YouTube Username
                            </label>
                            <input
                                id="moderator-username"
                                type="text"
                                placeholder="@username"
                                value={newModerator.username}
                                onChange={(e) =>
                                    setNewModerator({
                                        ...newModerator,
                                        username: e.target.value
                                    })
                                }
                                required
                            />

                            <label htmlFor="moderator-role">Role</label>
                            <select
                                id="moderator-role"
                                value={newModerator.role}
                                onChange={(e) =>
                                    setNewModerator({
                                        ...newModerator,
                                        role: e.target.value
                                    })
                                }
                            >
                                <option value="Moderator">Moderator</option>
                                <option value="Manager">Manager</option>
                            </select>

                            <div className="users-modal-actions">
                                <button
                                    type="button"
                                    className="users-cancel-btn"
                                    onClick={() => setShowModal(false)}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="add-moderator-btn"
                                >
                                    Add Moderator
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default Users;

