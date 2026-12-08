// src/App.jsx
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import "./styles/style.css";

import AppLayout from "./layouts/AppLayout";
import ProtectedRoute from "./components/ProtectedRoute";

import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Comments from "./pages/Comments";
import Channels from "./pages/Channels";
import UserProfile from "./pages/UserProfile";
import Videos from "./pages/VideoManagement";
import ModerationLog from "./pages/ModerationLog";
import Statistics from "./pages/Statistics";
import Moderators from "./pages/Moderators";
import Settings from './pages/Settings';
import AcceptInvitation from "./pages/AcceptInvitation";

function App() {
    return (
        <BrowserRouter>
            <Routes>
                {/* Public pages */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />

                {/* Authenticated application */}
                <Route element={<ProtectedRoute />}>
                    <Route element={<AppLayout />}>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/comments" element={<Comments />} />
                        <Route path="/channels" element={<Channels />} />
                        <Route path="/settings" element={<Settings />} />
                        <Route path="/profile" element={<UserProfile />} />
                        <Route path="/moderators" element={<Moderators />} />
                        <Route path="/videos" element={<Videos />} />
                        <Route path="/moderation-log" element={<ModerationLog />} />
                        <Route path="/test" element={<Navigate to="/moderation-log" replace />} />
                        <Route path="/statistics" element={<Statistics />} />
                        <Route
                            path="/invitations/join"
                            element={<AcceptInvitation />}
                        />
                        <Route
                            path="/invitations/accept/:token"
                            element={<AcceptInvitation />}
                        />
                    </Route>
                </Route>

                {/* Unknown routes */}
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </BrowserRouter>
    );
}

export default App;
