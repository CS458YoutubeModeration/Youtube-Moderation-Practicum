import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";

import darkLogo from "../assets/logo.png";
import lightLogo from "../assets/logo-light.png";

function ProtectedRoute() {
    const { isAuthenticated, loading } = useAuth();
    const { activeTheme } = useTheme();

    if (loading) {
        return (
            <div className="app-loading">
                <div className="app-loading__content">
                    <img
                        src={activeTheme === "dark" ? darkLogo : lightLogo}
                        alt="ChannelSide logo"
                        className="app-loading__logo"
                    />

                    <h1>ChannelSide</h1>

                    <div className="app-loading__status">
                        <span className="app-loading__spinner"></span>
                        <p>Loading your workspace...</p>
                    </div>
                </div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    return <Outlet />;
}

export default ProtectedRoute;
