import React from "react";
import { createRoot } from "react-dom/client";
import ReactDOM from 'react-dom';
import App from './App';
import { NotificationProvider } from "./contexts/NotificationContext.jsx";

console.log("React version:", React.version);

createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <NotificationProvider>
            <App />
        </NotificationProvider>
    </React.StrictMode>
)