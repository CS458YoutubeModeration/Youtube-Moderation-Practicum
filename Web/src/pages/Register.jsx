// src/pages/Register.jsx
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import "../styles/AuthPages.css";

function Register() {
    const { register, isAuthenticated, loading } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const returnTo = location.state?.from?.startsWith("/")
        ? location.state.from
        : "/";

    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [youtubeApiKey, setYoutubeApiKey] = useState("");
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

        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        setSubmitting(true);

        try {
            await register(username, email, password, youtubeApiKey);
            navigate(returnTo, { replace: true });
        } catch (err) {
            setError(
                err.response?.data?.detail || "Unable to register."
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <main className="auth-page">
            <section className="auth-card card">
                <header className="auth-header">
                    <h1>Create an account</h1>
                    <p>Set up your account to start managing channels and comments.</p>
                </header>

                <form className="auth-form" onSubmit={handleSubmit}>
                    {error && (
                        <p className="auth-error" role="alert">
                            {error}
                        </p>
                    )}

                    <label className="auth-field" htmlFor="username">
                        <span>Username</span>
                        <input
                            id="username"
                            type="text"
                            value={username}
                            onChange={(event) => setUsername(event.target.value)}
                            autoComplete="username"
                            minLength={3}
                            maxLength={50}
                            required
                        />
                    </label>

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
                            autoComplete="new-password"
                            minLength={12}
                            maxLength={128}
                            required
                        />
                    </label>

                    <label className="auth-field" htmlFor="confirm-password">
                        <span>Confirm password</span>
                        <input
                            id="confirm-password"
                            type="password"
                            value={confirmPassword}
                            onChange={(event) =>
                                setConfirmPassword(event.target.value)
                            }
                            autoComplete="new-password"
                            required
                        />
                    </label>

                    <label className="auth-field" htmlFor="youtube-api-key">
                        <span>YouTube API key (optional)</span>
                        <input
                            id="youtube-api-key"
                            type="password"
                            value={youtubeApiKey}
                            onChange={(event) =>
                                setYoutubeApiKey(event.target.value)
                            }
                            autoComplete="off"
                            maxLength={200}
                        />
                        <small className="auth-hint">
                            You can add or change this later in Settings.
                        </small>
                    </label>

                    <div className="auth-actions">
                        <button
                            type="submit"
                            className="auth-submit"
                            disabled={submitting}
                        >
                            {submitting ? "Creating account..." : "Register"}
                        </button>
                    </div>
                </form>

                <p className="auth-footer">
                    Already have an account? <Link to="/login" state={{ from: returnTo }}>Sign in</Link>
                </p>
            </section>
        </main>
    );
}

export default Register;
