
import {
    createContext,
    useCallback,
    useState,
    useRef,
    useEffect
} from "react";
import { Alert, Box, Stack } from "@mui/material";

export const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
    const [notifications, setNotifications] = useState([]);
    const nextId = useRef(0);
    const scrollRef = useRef(null);

    const notify = useCallback(
        (message, severity = "info", duration = 6000) => {
            const id = nextId.current++;

            setNotifications((current) => [
                ...current,
                {
                    id,
                    message,
                    severity,
                    duration,
                    expiresAt:
                        duration > 0 ? Date.now() + duration : null
                }
            ]);
        },
        []
    );

    const dismissNotification = useCallback((id) => {
        setNotifications((current) =>
            current.filter((notification) => notification.id !== id)
        );
    }, []);

    const handleClose = (id) => (_event, reason) => {
        if (reason === "clickaway") return;
        dismissNotification(id);
    };

    // Automatically dismiss each notification at its own expiration time.
    useEffect(() => {
        const timers = notifications
            .filter((notification) => notification.expiresAt !== null)
            .map((notification) => {
                const remaining = Math.max(
                    0,
                    notification.expiresAt - Date.now()
                );

                return setTimeout(() => {
                    dismissNotification(notification.id);
                }, remaining);
            });

        return () => {
            timers.forEach((timer) => clearTimeout(timer));
        };
    }, [notifications, dismissNotification]);

    // Scroll to the newest notification when one is added.

    useEffect(() => {
        const container = scrollRef.current;
        if (!container) return;

        // Keep the newest notification aligned with the bottom.
        container.scrollTop = container.scrollHeight;
    }, [notifications]);


    return (
        <NotificationContext.Provider value={{ notify }}>
            {children}

            <Box
                sx={{
                    position: "fixed",
                    bottom: 24,
                    right: 24,
                    zIndex: 9999,
                    width: 360,
                    maxWidth: "calc(100vw - 32px)",
                    height: "33vh",
                    maxHeight: 400,
                    minHeight: 0,
                    pointerEvents: "none"
                }}
            >
                <Stack
                    ref={scrollRef}
                    spacing={1}
                    sx={{
                        width: "100%",
                        height: "100%",
                        overflowY: "auto",
                        overflowX: "hidden",
                        display: "flex",
                        justifyContent: "flex-end",
                        flexDirection: "column",
                        alignItems: "stretch",
                        boxSizing: "border-box",

                        // Hide the scrollbar while retaining scrolling.
                        scrollbarWidth: "none",
                        msOverflowStyle: "none",
                        "&::-webkit-scrollbar": {
                            display: "none"
                        },

                        // Fade notifications as they approach the top.
                        maskImage:
                            "linear-gradient(to bottom, transparent 0%, black 22%)",
                        WebkitMaskImage:
                            "linear-gradient(to bottom, transparent 0%, black 22%)",

                        // Allow interaction with notifications in the tray.
                        pointerEvents: "auto"
                    }}
                >
                    {notifications.map((notification) => (
                        <Alert
                            key={notification.id}
                            onClose={handleClose(notification.id)}
                            severity={notification.severity}
                            variant="filled"
                            sx={{
                                flexShrink: 0,
                                width: "100%",
                                boxSizing: "border-box",
                                boxShadow: 3
                            }}
                        >
                            {notification.message}
                        </Alert>
                    ))}
                </Stack>
            </Box>
        </NotificationContext.Provider>
    );
}
