import { useEffect, useState } from "react";

import { useWorkspace } from "../contexts/WorkspaceContext";
import {
    getWorkspaceMembers,
    removeWorkspaceMember,
} from "../api/invitations";
import { useNotification } from "../hooks/useNotification";
import ContextMenu from "../components/ContextMenu";
import CreateInvitationModal from "../components/modals/CreateInvitationModal";
import ManageModeratorPermissionsModal from "../components/modals/ManageModeratorPermissionsModal";
import ConfirmationModal from "../components/modals/ConfirmationModal";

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
    const [removeTarget, setRemoveTarget] = useState(null);
    const [isRemoving, setIsRemoving] = useState(false);
    const { notify } = useNotification();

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

    async function handleRemoveConfirm() {
        if (!removeTarget || isRemoving) return;

        setIsRemoving(true);

        try {
            await removeWorkspaceMember(
                activeWorkspaceId,
                removeTarget.member_id
            );

            setWorkspaceMembers((current) =>
                current
                    ? {
                        ...current,
                        members: current.members.filter(
                            (member) =>
                                member.member_id !== removeTarget.member_id
                        ),
                    }
                    : current
            );

            notify(
                `${removeTarget.username} was removed from the workspace.`,
                "success",
                5000
            );
            setRemoveTarget(null);
        } catch (error) {
            notify(
                error.response?.data?.detail ||
                    "Unable to remove the moderator.",
                "error",
                6000
            );
        } finally {
            setIsRemoving(false);
        }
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

                    <section className="moderators-list-section">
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
                                                            {
                                                                id: "remove",
                                                                label: "Remove moderator",
                                                                onClick: () =>
                                                                    setRemoveTarget(member),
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

            <ConfirmationModal
                open={Boolean(removeTarget)}
                title="Remove moderator"
                description={
                    removeTarget
                        ? `Remove ${removeTarget.username} from this workspace? They will lose access immediately and need a new invite to rejoin.`
                        : ""
                }
                confirmLabel={isRemoving ? "Removing…" : "Remove"}
                isSubmitting={isRemoving}
                onConfirm={handleRemoveConfirm}
                onClose={() => setRemoveTarget(null)}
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
