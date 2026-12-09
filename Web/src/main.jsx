// src/main.jsx
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { WorkspaceProvider } from "./contexts/WorkspaceContext";
import { NotificationProvider } from "./contexts/NotificationContext";
import { AuthProvider } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext.jsx";
import { BackgroundScanProvider } from "./contexts/BackgroundScanContext";
import ExtensionSyncBridge from "./components/ExtensionSyncBridge";

createRoot(document.getElementById("root")).render(
    <React.StrictMode>
        <ThemeProvider>
            <NotificationProvider>
                <AuthProvider>
                    <WorkspaceProvider>
                        <BackgroundScanProvider>
                            <ExtensionSyncBridge />
                            <App />
                        </BackgroundScanProvider>
                    </WorkspaceProvider>
                </AuthProvider>
            </NotificationProvider>
        </ThemeProvider>
    </React.StrictMode>
);
;
