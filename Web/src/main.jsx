import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { NotificationProvider } from "./contexts/NotificationContext.jsx";
import { ThemeProvider } from "./contexts/ThemeContext.jsx";

createRoot(document.getElementById("root")).render(
    <React.StrictMode>
        <ThemeProvider>
            <NotificationProvider>
                <App />
            </NotificationProvider>
        </ThemeProvider>
    </React.StrictMode>
);
