import { useEffect, useState } from "react";

import { useWorkspace } from "../contexts/WorkspaceContext";
import { getWorkspaceMembers } from "../api/invitations";
import ContextMenu from "../components/ContextMenu";
import CreateInvitationModal from "../components/modals/CreateInvitationModal";
import ManageModeratorPermissionsModal from "../components/modals/ManageModeratorPermissionsModal";

import "../styles/ManagementPage.css";
import "../styles/Moderators.css";

function Moderators() {
    const { activeWorkspace, activeWorkspaceId } = useWorkspace();
    const [workspaceMembers, setWorkspaceMembers] = useState(null);
    const [membersWorkspaceId, setMembersWorkspaceId] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [inviteModalOpen, setInviteModalOpen] = useState(false);
    const [permissionTarget, setPermissionTarget] = useState(null);

    useEffect(() => {
        if (!activeWorkspaceId) {
            setWorkspaceMembers(null);
            setMembersWorkspaceId(null);
            setLoadError("");
            setIsLoading(false);
            return undefined;
        }

        let cancelled = false;
        setWorkspaceMembers(null);
        setMembersWorkspaceId(null);
        setIsLoading(true);
        setLoadError("");

        getWorkspaceMembers(activeWorkspaceId)
            .then((result) => {
                if (!cancelled) {
                    setWorkspaceMembers(result);
                    setMembersWorkspaceId(activeWorkspaceId);
                }
            })
            .catch((error) => {
                if (!cancelled) {
                    setMembersWorkspaceId(activeWorkspaceId);
                    setLoadError(
                        error.response?.data?.detail ||
                            "Unable to load workspace members."
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [activeWorkspaceId]);

    function handlePermissionsSaved(result) {
        setWorkspaceMembers((current) => {
            if (!current) return current;

            return {
                ...current,
                members: current.members.map((member) =>
                    member.member_id === result.member_id
                        ? {
                            ...member,
                            can_create_invites: result.can_create_invites,
                            permissions: result.permissions,
                        }
                        : member
                ),
            };
        });
    }

    const isMembersLoading =
        isLoading || membersWorkspaceId !== activeWorkspaceId;
    const members = workspaceMembers?.members ?? [];
    const ownerCount = members.filter((member) => member.role === "owner").length;
    const moderatorCount = members.filter(
        (member) => member.role === "moderator"
    ).length;

    return (
        <main className="management-page moderators-page">
            <header className="management-page__header">
                <div>
                    <h1>Workspace Moderators</h1>
                    <p>
                        Manage workspace members and moderator permissions
                        {activeWorkspace?.name
                            ? ` for ${activeWorkspace.name}.`
                            : "."}
                    </p>
                </div>

                {!isMembersLoading && workspaceMembers?.can_create_invites && (
                    <div className="moderators-page__actions">
                        <button
                            type="button"
                            className="moderators-page__invite-button"
                            onClick={() => setInviteModalOpen(true)}
                        >
                            <span aria-hidden="true">+</span>
                            Invite moderator
                        </button>
                    </div>
                )}
            </header>

            {!activeWorkspaceId ? (
                <div className="moderators-empty card">
                    <h2>No workspace selected</h2>
                    <p>Select a workspace to manage its moderators.</p>
                </div>
            ) : isMembersLoading ? (
                <div className="moderators-empty">
                    <p>Loading workspace members…</p>
                </div>
            ) : loadError ? (
                <div className="moderators-empty card" role="alert">
                    <h2>Unable to load workspace members</h2>
                    <p>{loadError}</p>
                </div>
            ) : workspaceMembers ? (
                <>
                    <section
                        className="moderators-overview"
                        aria-label="Workspace membership summary"
                    >
                        <StatCard label="Workspace members" value={members.length} />
                        <StatCard label="Owners" value={ownerCount} />
                        <StatCard label="Moderators" value={moderatorCount} />
                    </section>

                    <section className="moderators-list-section">
                        <div className="moderators-list-section__header">
                            <div>
                                <h2>Workspace members</h2>
                                <p>
                                    {workspaceMembers.can_manage_permissions
                                        ? "Choose what each moderator can do in the workspace and on individual channels."
                                        : "Members and their workspace roles."}
                                </p>
                            </div>
                        </div>

                        {members.length > 0 ? (
                            <div className="moderators-list">
                                {members.map((member) => (
                                    <article
                                        key={member.member_id}
                                        className="moderator-card card"
                                    >
                                        <div className="moderator-card__avatar">
                                            {member.username
                                                .charAt(0)
                                                .toUpperCase()}
                                        </div>

                                        <div className="moderator-card__identity">
                                            <h3>{member.username}</h3>
                                            <p>
                                                Joined{" "}
                                                {new Date(
                                                    member.joined_at
                                                ).toLocaleDateString()}
                                            </p>
                                        </div>

                                        <div className="moderator-card__details">
                                            <span
                                                className={[
                                                    "moderator-card__role",
                                                    `moderator-card__role--${member.role}`,
                                                ].join(" ")}
                                            >
                                                {member.role === "owner"
                                                    ? "Owner"
                                                    : "Moderator"}
                                            </span>
                                        </div>

                                        {workspaceMembers.can_manage_permissions &&
                                            member.role === "moderator" && (
                                                <div className="moderator-card__menu">
                                                    <ContextMenu
                                                        label={`Actions for ${member.username}`}
                                                        items={[
                                                            {
                                                                id: "permissions",
                                                                label: "Manage permissions",
                                                                onClick: () =>
                                                                    setPermissionTarget(member),
                                                            },
                                                        ]}
                                                    />
                                                </div>
                                            )}
                                    </article>
                                ))}
                            </div>
                        ) : (
                            <div className="moderators-empty card">
                                <p>No active workspace members were found.</p>
                            </div>
                        )}
                    </section>
                </>
            ) : (
                <div className="moderators-empty">
                    <p>Loading workspace members…</p>
                </div>
            )}

            <CreateInvitationModal
                open={inviteModalOpen}
                workspaceId={activeWorkspaceId}
                canDetermineInvitePermissions={
                    workspaceMembers?.can_determine_invite_permissions ?? false
                }
                channels={workspaceMembers?.channels ?? []}
                grantablePermissions={
                    workspaceMembers?.grantable_permissions ?? []
                }
                onClose={() => setInviteModalOpen(false)}
            />

            <ManageModeratorPermissionsModal
                open={Boolean(permissionTarget)}
                workspaceId={activeWorkspaceId}
                channels={workspaceMembers?.channels ?? []}
                grantablePermissions={
                    workspaceMembers?.grantable_permissions ?? []
                }
                moderator={permissionTarget}
                onClose={() => setPermissionTarget(null)}
                onSaved={handlePermissionsSaved}
            />
        </main>
    );
}

function StatCard({ label, value }) {
    return (
        <article className="moderators-stat-card card">
            <p className="moderators-stat-card__label">{label}</p>
            <p className="moderators-stat-card__value">{value}</p>
        </article>
    );
}

export default Moderators;
