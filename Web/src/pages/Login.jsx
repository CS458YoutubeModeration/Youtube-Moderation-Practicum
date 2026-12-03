// src/pages/Login.jsx
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import "../styles/AuthPages.css";

function Login() {
    const { login, isAuthenticated, loading } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const returnTo = location.state?.from?.startsWith("/")
        ? location.state.from
        : "/";

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    if (loading) {
        return <div className="auth-page">Loading...</div>;
    }

    if (isAuthenticated) {
        return <Navigate to={returnTo} replace />;
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setError("");
        setSubmitting(true);

        try {
            await login(email, password);
            navigate(returnTo, { replace: true });
        } catch (err) {
            setError(
                err.response?.data?.detail || "Unable to log in."
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <main className="auth-page">
            <section className="auth-card card">
                <header className="auth-header">
                    <h1>Sign in</h1>
                    <p>Access your workspaces, channels, and moderation tools.</p>
                </header>

                <form className="auth-form" onSubmit={handleSubmit}>
                    {error && (
                        <p className="auth-error" role="alert">
                            {error}
                        </p>
                    )}

                    <label className="auth-field" htmlFor="email">
                        <span>Email</span>
                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            autoComplete="email"
                            required
                        />
                    </label>

                    <label className="auth-field" htmlFor="password">
                        <span>Password</span>
                        <input
                            id="password"
                            type="password"
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            autoComplete="current-password"
                            required
                        />
                    </label>

                    <div className="auth-actions">
                        <button
                            type="submit"
                            className="auth-submit"
                            disabled={submitting}
                        >
                            {submitting ? "Signing in..." : "Sign in"}
                        </button>
                    </div>
                </form>

                <p className="auth-footer">
                    Don&apos;t have an account? <Link to="/register" state={{ from: returnTo }}>Register</Link>
                </p>
            </section>
        </main>
    );
}

export default Login;
