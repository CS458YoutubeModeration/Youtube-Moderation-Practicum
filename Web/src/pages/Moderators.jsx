
import { useState } from "react";

import ContextMenu from "../components/ContextMenu";

import "../styles/ManagementPage.css";
import "../styles/Moderators.css";


const dummyModerators = [
    {
        id: 1,
        name: "Peter Amendt",
        email: "peter@example.com",
        role: "Owner",
        joinedAt: "October 12, 2026",
        initials: "PA",
    },
    {
        id: 2,
        name: "Alex Johnson",
        email: "alex@example.com",
        role: "Administrator",
        joinedAt: "October 18, 2026",
        initials: "AJ",
    },
    {
        id: 3,
        name: "Morgan Smith",
        email: "morgan@example.com",
        role: "Moderator",
        joinedAt: "November 2, 2026",
        initials: "MS",
    },
    {
        id: 4,
        name: "Taylor Williams",
        email: "taylor@example.com",
        role: "Moderator",
        joinedAt: "November 15, 2026",
        initials: "TW",
    },
];


function Moderators() {
    const [moderators] = useState(dummyModerators);

    function handleMenuAction(action, moderator) {
        console.info(
            `Moderator action: ${action}`,
            moderator
        );
    }

    function getMenuItems(moderator) {
        return [
            {
                id: "permissions",
                label: "View permissions",
                onClick: () =>
                    handleMenuAction("View permissions", moderator),
            },
            {
                id: "role",
                label: "Change role",
                onClick: () =>
                    handleMenuAction("Change role", moderator),
            },
            {
                id: "remove",
                label: "Remove from workspace",
                onClick: () =>
                    handleMenuAction("Remove from workspace", moderator),
            },
        ];
    }

    return (
        <main className="management-page moderators-page">
            <header className="management-page__header">
                <div>
                    <h1>Workspace Moderators</h1>
                    <p>
                        Manage the users who have access to this workspace
                        and configure their permissions.
                    </p>
                </div>

                <div className="moderators-page__actions">
                    <button
                        type="button"
                        className="moderators-page__invite-button"
                        onClick={() => {
                            console.info("Open invite moderator modal");
                        }}
                    >
                        <span aria-hidden="true">+</span>
                        Invite moderator
                    </button>
                </div>
            </header>


            <section className="moderators-overview">
                <article className="moderators-stat-card card">
                    <p className="moderators-stat-card__label">
                        Workspace members
                    </p>
                    <p className="moderators-stat-card__value">
                        {moderators.length}
                    </p>
                </article>

                <article className="moderators-stat-card card">
                    <p className="moderators-stat-card__label">
                        Administrators
                    </p>
                    <p className="moderators-stat-card__value">
                        {moderators.filter(
                            user => user.role === "Administrator"
                        ).length}
                    </p>
                </article>

                <article className="moderators-stat-card card">
                    <p className="moderators-stat-card__label">
                        Moderators
                    </p>
                    <p className="moderators-stat-card__value">
                        {moderators.filter(
                            user => user.role === "Moderator"
                        ).length}
                    </p>
                </article>
            </section>


            <section className="moderators-list-section">
                <div className="moderators-list-section__header">
                    <div>
                        <h2>Workspace members</h2>
                        <p>
                            Users currently affiliated with this workspace.
                        </p>
                    </div>
                </div>

                <div className="moderators-list">
                    {moderators.map(moderator => (
                        <article
                            key={moderator.id}
                            className="moderator-card card"
                        >
                            <div className="moderator-card__avatar">
                                {moderator.initials}
                            </div>

                            <div className="moderator-card__identity">
                                <h3>{moderator.name}</h3>
                                <p>{moderator.email}</p>
                            </div>

                            <div className="moderator-card__details">
                                <span
                                    className={[
                                        "moderator-card__role",
                                        `moderator-card__role--${moderator.role
                                            .toLowerCase()
                                            .replaceAll(" ", "-")}`,
                                    ].join(" ")}
                                >
                                    {moderator.role}
                                </span>

                                <span className="moderator-card__joined">
                                    Joined {moderator.joinedAt}
                                </span>
                            </div>

                            <div className="moderator-card__menu">
                                <ContextMenu
                                    label={`Actions for ${moderator.name}`}
                                    items={getMenuItems(moderator)}
                                />
                            </div>
                        </article>
                    ))}
                </div>
            </section>
        </main>
    );
}


export default Moderators;