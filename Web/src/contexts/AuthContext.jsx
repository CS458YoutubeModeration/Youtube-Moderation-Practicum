// src/contexts/AuthContext.jsx
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
} from "react";

import {
    login as loginRequest,
    register as registerRequest,
    refreshSession,
    logout as logoutRequest,
} from "../api/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [account, setAccount] = useState(null);
    const [loading, setLoading] = useState(true);

    // Restore an existing session when the application starts.
    const restoreSession = useCallback(async () => {
        try {
            const currentAccount = await refreshSession();
            setAccount(currentAccount);
            return currentAccount;
        } catch {
            setAccount(null);
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        restoreSession();
    }, [restoreSession]);

    const login = useCallback(async (email, password) => {
        const currentAccount = await loginRequest(email, password);
        setAccount(currentAccount);
        return currentAccount;
    }, []);

    const register = useCallback(async (username, email, password, youtubeApiKey) => {
        const currentAccount = await registerRequest(
            username,
            email,
            password,
            youtubeApiKey
        );

        setAccount(currentAccount);
        return currentAccount;
    }, []);

    const logout = useCallback(async () => {
        try {
            await logoutRequest();
        } finally {
            setAccount(null);
        }
    }, []);

    const value = {
        account,
        loading,
        isAuthenticated: Boolean(account),
        login,
        register,
        logout,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }

    return context;
}
