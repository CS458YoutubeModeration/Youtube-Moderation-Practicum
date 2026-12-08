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

// Handles both /invitations/join (type a code) and
// /invitations/accept/:token (code carried in an invitation link).
function AcceptInvitation() {
    const { token } = useParams();
    const navigate = useNavigate();
    const { notify } = useNotification();
    const { refreshWorkspaces } = useWorkspace();
    const [codeInput, setCodeInput] = useState("");
    const [invitation, setInvitation] = useState(null);
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(Boolean(token));
    const [isAccepting, setIsAccepting] = useState(false);

    useEffect(() => {
        setInvitation(null);
        setError("");

        if (!token) {
            setIsLoading(false);
            return undefined;
        }

        let cancelled = false;

        async function loadInvitation() {
            setIsLoading(true);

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

    function handleCodeSubmit(event) {
        event.preventDefault();

        const code = codeInput.trim();
        if (!code) return;

        navigate(`/invitations/accept/${encodeURIComponent(code)}`);
    }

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
                {!token ? (
                    <form onSubmit={handleCodeSubmit}>
                        <p className="moderators-stat-card__label">
                            JOIN A WORKSPACE
                        </p>
                        <h1>Enter an invitation code</h1>
                        <p>
                            Ask a workspace owner or moderator for an
                            invitation code, then enter it below.
                        </p>
                        <div className="invitation-code-entry">
                            <input
                                className="invitation-code-display"
                                aria-label="Invitation code"
                                placeholder="XXXX-XXXX"
                                autoComplete="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                maxLength={128}
                                value={codeInput}
                                onChange={(event) =>
                                    setCodeInput(event.target.value)
                                }
                                autoFocus
                            />
                            <button
                                type="submit"
                                className="moderators-page__invite-button"
                                disabled={!codeInput.trim()}
                            >
                                Continue
                            </button>
                        </div>
                    </form>
                ) : isLoading ? (
                    <p>Loading invitation…</p>
                ) : error ? (
                    <div role="alert">
                        <h1>Invitation unavailable</h1>
                        <p>{error}</p>
                        <div className="invitation-accept-actions">
                            <button
                                type="button"
                                className="moderators-page__invite-button"
                                onClick={() => navigate("/invitations/join")}
                            >
                                Enter a different code
                            </button>
                            <button
                                type="button"
                                className="management-button"
                                onClick={() => navigate("/")}
                            >
                                Go to dashboard
                            </button>
                        </div>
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
