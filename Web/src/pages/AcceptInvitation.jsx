import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { useNotification } from "../hooks/useNotification";
import { useWorkspace } from "../contexts/WorkspaceContext";
import {
    acceptWorkspaceInvitation,
    getInvitationPreview,
} from "../api/invitations";
import "../styles/ManagementPage.css";
import "../styles/Moderators.css";

function AcceptInvitation() {
    const { token } = useParams();
    const navigate = useNavigate();
    const { notify } = useNotification();
    const { refreshWorkspaces } = useWorkspace();
    const [invitation, setInvitation] = useState(null);
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [isAccepting, setIsAccepting] = useState(false);

    useEffect(() => {
        let cancelled = false;

        async function loadInvitation() {
            setIsLoading(true);
            setError("");

            try {
                const result = await getInvitationPreview(token);
                if (!cancelled) setInvitation(result);
            } catch (requestError) {
                if (!cancelled) {
                    setError(
                        requestError.response?.data?.detail ||
                            "This invitation is invalid or no longer available."
                    );
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        }

        loadInvitation();
        return () => {
            cancelled = true;
        };
    }, [token]);

    async function handleAccept() {
        if (isAccepting || !invitation) return;

        setIsAccepting(true);
        setError("");

        try {
            const result = await acceptWorkspaceInvitation(token);
            await refreshWorkspaces(result.workspace_id);
            notify(
                `You joined ${result.workspace_name} as a moderator.`,
                "success",
                6000
            );
            navigate("/moderators", { replace: true });
        } catch (requestError) {
            setError(
                requestError.response?.data?.detail ||
                    "Unable to accept this invitation."
            );
        } finally {
            setIsAccepting(false);
        }
    }

    return (
        <main className="management-page moderators-page">
            <section className="invitation-accept-card card">
                {isLoading ? (
                    <p>Loading invitation…</p>
                ) : error ? (
                    <div role="alert">
                        <h1>Invitation unavailable</h1>
                        <p>{error}</p>
                        <button
                            type="button"
                            className="management-button"
                            onClick={() => navigate("/")}
                        >
                            Go to dashboard
                        </button>
                    </div>
                ) : invitation ? (
                    <>
                        <p className="moderators-stat-card__label">
                            MODERATOR INVITATION
                        </p>
                        <h1>Join {invitation.workspace_name}</h1>
                        <p>
                            {invitation.inviter_username} invited you to join
                            this workspace as a moderator. The invitation
                            expires on{" "}
                            {new Date(invitation.expires_at).toLocaleString()}.
                        </p>
                        <p>
                            This invitation includes access to{" "}
                            {invitation.channel_count} channel
                            {invitation.channel_count === 1 ? "" : "s"}.
                        </p>
                        <button
                            type="button"
                            className="moderators-page__invite-button"
                            onClick={handleAccept}
                            disabled={isAccepting}
                        >
                            {isAccepting
                                ? "Accepting…"
                                : "Accept moderator invitation"}
                        </button>
                    </>
                ) : null}
            </section>
        </main>
    );
}

export default AcceptInvitation;
