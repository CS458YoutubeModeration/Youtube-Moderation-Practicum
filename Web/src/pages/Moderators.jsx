import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useWorkspace } from "../contexts/WorkspaceContext";
import { useNotification } from "../hooks/useNotification";
import {
    getWorkspaceInvitations,
    getWorkspaceMembers,
    leaveWorkspace,
    removeWorkspaceMember,
    revokeWorkspaceInvitation,
} from "../api/invitations";
import ContextMenu from "../components/ContextMenu";
import ConfirmationModal from "../components/modals/ConfirmationModal";
import CreateInvitationModal from "../components/modals/CreateInvitationModal";
import ManageModeratorPermissionsModal from "../components/modals/ManageModeratorPermissionsModal";

import "../styles/ManagementPage.css";
import "../styles/Moderators.css";

function Moderators() {
    const { activeWorkspace, activeWorkspaceId, refreshWorkspaces } =
        useWorkspace();
    const navigate = useNavigate();
    const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
    const [isLeaving, setIsLeaving] = useState(false);
    const [workspaceMembers, setWorkspaceMembers] = useState(null);
    const [membersWorkspaceId, setMembersWorkspaceId] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [inviteModalOpen, setInviteModalOpen] = useState(false);
    const [permissionTarget, setPermissionTarget] = useState(null);
    const { notify } = useNotification();
    const [invitations, setInvitations] = useState([]);
    const [invitationsError, setInvitationsError] = useState("");
    const [revokeTarget, setRevokeTarget] = useState(null);
    const [isRevoking, setIsRevoking] = useState(false);
    const [removeTarget, setRemoveTarget] = useState(null);
    const [isRemoving, setIsRemoving] = useState(false);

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

    const canCreateInvites =
        membersWorkspaceId === activeWorkspaceId &&
        Boolean(workspaceMembers?.can_create_invites);

    const loadInvitations = useCallback(async () => {
        if (!activeWorkspaceId || !canCreateInvites) {
            setInvitations([]);
            setInvitationsError("");
            return;
        }

        try {
            const result = await getWorkspaceInvitations(activeWorkspaceId);
            setInvitations(result.invitations);
            setInvitationsError("");
        } catch (error) {
            setInvitations([]);
            setInvitationsError(
                error.response?.data?.detail ||
                    "Unable to load pending invitations."
            );
        }
    }, [activeWorkspaceId, canCreateInvites]);

    useEffect(() => {
        loadInvitations();
    }, [loadInvitations]);

    async function handleRevokeConfirm() {
        if (!revokeTarget) return;

        setIsRevoking(true);
        try {
            await revokeWorkspaceInvitation(
                activeWorkspaceId,
                revokeTarget.id
            );
            notify("Invitation revoked.", "success");
            setRevokeTarget(null);
            await loadInvitations();
        } catch (error) {
            notify(
                error.response?.data?.detail ||
                    "Unable to revoke the invitation.",
                "error",
                6000
            );
        } finally {
            setIsRevoking(false);
        }
    }

    async function handleLeaveConfirm() {
        const workspaceName = activeWorkspace?.name ?? "the workspace";

        setIsLeaving(true);
        try {
            await leaveWorkspace(activeWorkspaceId);
            setLeaveConfirmOpen(false);
            // The workspace is no longer in the list; another one is
            // selected automatically.
            await refreshWorkspaces();
            notify(`You left ${workspaceName}.`, "success", 6000);
            navigate("/profile", { replace: true });
        } catch (error) {
            notify(
                error.response?.data?.detail ||
                    "Unable to leave the workspace.",
                "error",
                6000
            );
        } finally {
            setIsLeaving(false);
        }
    }

    async function handleRemoveConfirm() {
        if (!removeTarget) return;

        setIsRemoving(true);
        try {
            const result = await removeWorkspaceMember(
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
                result.revoked_invitation_count > 0
                    ? `${removeTarget.username} was removed and ${result.revoked_invitation_count} of their pending invitations were revoked.`
                    : `${removeTarget.username} was removed from the workspace.`,
                "success",
                6000
            );
            setRemoveTarget(null);
            // Their pending invitations were revoked.
            await loadInvitations();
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

                {!isMembersLoading && workspaceMembers && (
                    <div className="moderators-page__actions">
                        {!workspaceMembers.is_owner && (
                            <button
                                type="button"
                                className="management-button moderators-page__leave-button"
                                onClick={() => setLeaveConfirmOpen(true)}
                            >
                                Leave workspace
                            </button>
                        )}
                        {workspaceMembers.can_create_invites && (
                            <button
                                type="button"
                                className="moderators-page__invite-button"
                                onClick={() => setInviteModalOpen(true)}
                            >
                                <span aria-hidden="true">+</span>
                                Invite moderator
                            </button>
                        )}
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
                                                                label: "Remove from workspace",
                                                                variant: "danger",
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

                    {canCreateInvites && (
                        <section className="invitations-section">
                            <h2>Pending invitations</h2>
                            {invitationsError ? (
                                <div className="moderators-empty card" role="alert">
                                    <p>{invitationsError}</p>
                                </div>
                            ) : invitations.length > 0 ? (
                                <div className="invitations-list">
                                    {invitations.map((invitation) => (
                                        <InvitationRow
                                            key={invitation.id}
                                            invitation={invitation}
                                            showCreator={workspaceMembers.is_owner}
                                            onRevoke={() =>
                                                setRevokeTarget(invitation)
                                            }
                                        />
                                    ))}
                                </div>
                            ) : (
                                <div className="moderators-empty card">
                                    <p>
                                        {workspaceMembers.is_owner
                                            ? "There are no pending invitations."
                                            : "You have no pending invitations."}
                                    </p>
                                </div>
                            )}
                        </section>
                    )}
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
                isOwner={workspaceMembers?.is_owner ?? false}
                onClose={() => setInviteModalOpen(false)}
                onCreated={loadInvitations}
            />

            <ConfirmationModal
                open={leaveConfirmOpen}
                title={`Leave ${activeWorkspace?.name ?? "this workspace"}?`}
                description="You will lose access to this workspace and its channels straight away, and any pending invitations you created will be revoked. You will need a new invitation to rejoin."
                confirmLabel={isLeaving ? "Leaving…" : "Leave workspace"}
                isSubmitting={isLeaving}
                onConfirm={handleLeaveConfirm}
                onClose={() => setLeaveConfirmOpen(false)}
            />

            <ConfirmationModal
                open={Boolean(removeTarget)}
                title={`Remove ${removeTarget?.username ?? "moderator"}?`}
                description={`${removeTarget?.username ?? "This moderator"} will lose access to this workspace and its channels straight away, and any pending invitations they created will be revoked. You can invite them again later.`}
                confirmLabel={isRemoving ? "Removing…" : "Remove"}
                isSubmitting={isRemoving}
                onConfirm={handleRemoveConfirm}
                onClose={() => setRemoveTarget(null)}
            />

            <ConfirmationModal
                open={Boolean(revokeTarget)}
                title="Revoke invitation?"
                description="Nobody will be able to join with this invitation's code or link. Moderators who already joined keep their access."
                confirmLabel={isRevoking ? "Revoking…" : "Revoke"}
                isSubmitting={isRevoking}
                onConfirm={handleRevokeConfirm}
                onClose={() => setRevokeTarget(null)}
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

function describeInvitationUses(invitation) {
    if (invitation.max_uses === 1) return "Single use";
    if (invitation.max_uses === null) {
        return `${invitation.use_count} used · unlimited`;
    }
    return `${invitation.use_count} of ${invitation.max_uses} used`;
}

function InvitationRow({ invitation, showCreator, onRevoke }) {
    return (
        <article className="invitation-row card">
            <div className="invitation-row__details">
                <h3>{describeInvitationUses(invitation)}</h3>
                <p>
                    {showCreator && invitation.created_by_username
                        ? `Created by ${invitation.created_by_username} · `
                        : ""}
                    Created{" "}
                    {new Date(invitation.created_at).toLocaleDateString()}
                    {" · "}Expires{" "}
                    {new Date(invitation.expires_at).toLocaleString()}
                    {invitation.permission_count > 0
                        ? ` · ${invitation.permission_count} permission${
                              invitation.permission_count === 1 ? "" : "s"
                          }`
                        : ""}
                </p>
            </div>
            <button
                type="button"
                className="management-button invitation-row__revoke"
                onClick={onRevoke}
            >
                Revoke
            </button>
        </article>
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
