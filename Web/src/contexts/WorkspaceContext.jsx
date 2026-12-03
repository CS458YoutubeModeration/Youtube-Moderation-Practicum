// src/contexts/WorkspaceContext.jsx
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
} from "react";

import { useAuth } from "./AuthContext";
import { getWorkspaces } from "../api/workspaces";

const WorkspaceContext = createContext(null);

function getStorageKey(accountId) {
    return `channelside_active_workspace_${accountId}`;
}

export function WorkspaceProvider({ children }) {
    const { account, loading: authLoading } = useAuth();

    const [workspaces, setWorkspaces] = useState([]);
    const [activeWorkspaceId, setActiveWorkspaceId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const refreshWorkspaces = useCallback(
        async (preferredWorkspaceId = null) => {
            if (!account?.account_id) {
                setWorkspaces([]);
                setActiveWorkspaceId(null);
                setError(null);
                setLoading(false);
                return [];
            }

            setLoading(true);
            setError(null);

            try {
                const results = await getWorkspaces();

                setWorkspaces(results);

                const storageKey = getStorageKey(account.account_id);
                const storedId = localStorage.getItem(storageKey);

                const storedWorkspace = results.find(
                    (workspace) => String(workspace.id) === storedId
                );

                const preferredWorkspace = results.find(
                    (workspace) =>
                        String(workspace.id) === String(preferredWorkspaceId)
                );

                const selectedWorkspace =
                    preferredWorkspace || storedWorkspace || results[0] || null;

                setActiveWorkspaceId(selectedWorkspace?.id ?? null);

                if (selectedWorkspace) {
                    localStorage.setItem(
                        storageKey,
                        String(selectedWorkspace.id)
                    );
                } else {
                    localStorage.removeItem(storageKey);
                }

                return results;
            } catch (err) {
                setError(
                    err.response?.data?.detail ||
                        "Unable to load workspaces."
                );
                setWorkspaces([]);
                setActiveWorkspaceId(null);
                return [];
            } finally {
                setLoading(false);
            }
        },
        [account?.account_id]
    );

    useEffect(() => {
        if (authLoading) {
            return;
        }

        refreshWorkspaces();
    }, [authLoading, refreshWorkspaces]);

    const selectWorkspace = useCallback(
        (workspaceId) => {
            const workspace = workspaces.find(
                (item) => item.id === Number(workspaceId)
            );

            if (!workspace || !account?.account_id) {
                return;
            }

            setActiveWorkspaceId(workspace.id);

            localStorage.setItem(
                getStorageKey(account.account_id),
                String(workspace.id)
            );
        },
        [workspaces, account?.account_id]
    );

    const activeWorkspace =
        workspaces.find(
            (workspace) => workspace.id === activeWorkspaceId
        ) || null;

    const value = {
        workspaces,
        activeWorkspace,
        activeWorkspaceId,
        selectWorkspace,
        refreshWorkspaces,
        loading: authLoading || loading,
        error,
    };

    return (
        <WorkspaceContext.Provider value={value}>
            {children}
        </WorkspaceContext.Provider>
    );
}

export function useWorkspace() {
    const context = useContext(WorkspaceContext);

    if (!context) {
        throw new Error(
            "useWorkspace must be used within a WorkspaceProvider"
        );
    }

    return context;
}
