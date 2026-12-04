
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import logo from "../assets/logo.png";

function ProtectedRoute() {
    const { isAuthenticated, loading } = useAuth();

    if (loading) {
        return (
            <div className="app-loading">
                <div className="app-loading__content">
                    <img
                        src={logo}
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

