import {
    createContext,
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";

import { getScanStatus } from "../api/scans";
import { useNotification } from "../hooks/useNotification";

export const BackgroundScanContext = createContext(null);

const TERMINAL_STATUSES = new Set([
    "completed",
    "partially_completed",
    "failed",
]);

function wait(milliseconds, signal) {
    return new Promise((resolve) => {
        if (signal.aborted) {
            resolve();
            return;
        }

        const finish = () => {
            clearTimeout(timeoutId);
            signal.removeEventListener("abort", finish);
            resolve();
        };

        const timeoutId = setTimeout(finish, milliseconds);
        signal.addEventListener("abort", finish, { once: true });
    });
}

export function BackgroundScanProvider({ children }) {
    const { notify } = useNotification();
    const [lastCompletedScan, setLastCompletedScan] = useState(null);
    const activeMonitors = useRef(new Map());
    const notifyRef = useRef(notify);

    useEffect(() => {
        notifyRef.current = notify;
    }, [notify]);

    const trackScan = useCallback((scan, { workspaceId, label } = {}) => {
        const scanId = scan?.scan_id;

        if (!scanId || !workspaceId || activeMonitors.current.has(scanId)) {
            return false;
        }

        const controller = new AbortController();
        const scanLabel = label || "Scan";
        activeMonitors.current.set(scanId, controller);

        async function monitor() {
            let consecutiveErrors = 0;
            let connectionWarningSent = false;

            while (!controller.signal.aborted) {
                try {
                    const current = await getScanStatus(
                        scanId,
                        workspaceId,
                        controller.signal
                    );
                    consecutiveErrors = 0;

                    if (TERMINAL_STATUSES.has(current.status)) {
                        if (current.status === "completed") {
                            notifyRef.current(
                                `${scanLabel} completed successfully.`,
                                "success",
                                6000
                            );
                        } else if (current.status === "partially_completed") {
                            notifyRef.current(
                                `${scanLabel} finished with some operations failing.`,
                                "warning",
                                8000
                            );
                        } else {
                            notifyRef.current(
                                `${scanLabel} failed${current.error ? `: ${current.error}` : "."}`,
                                "error",
                                10000
                            );
                        }

                        setLastCompletedScan({
                            scanId,
                            workspaceId,
                            status: current.status,
                        });
                        activeMonitors.current.delete(scanId);
                        return;
                    }
                } catch (error) {
                    if (controller.signal.aborted) return;

                    const responseStatus = error.response?.status;
                    if ([401, 403, 404].includes(responseStatus)) {
                        notifyRef.current(
                            `${scanLabel} is still running, but its status can no longer be checked.`,
                            "warning",
                            8000
                        );
                        activeMonitors.current.delete(scanId);
                        return;
                    }

                    consecutiveErrors += 1;
                    if (consecutiveErrors >= 3 && !connectionWarningSent) {
                        notifyRef.current(
                            `The app temporarily cannot check ${scanLabel.toLowerCase()} status. It will keep trying in the background.`,
                            "warning",
                            8000
                        );
                        connectionWarningSent = true;
                    }
                }

                await wait(2000, controller.signal);
            }
        }

        void monitor();
        return true;
    }, []);

    useEffect(() => () => {
        for (const controller of activeMonitors.current.values()) {
            controller.abort();
        }
        activeMonitors.current.clear();
    }, []);

    return (
        <BackgroundScanContext.Provider
            value={{ trackScan, lastCompletedScan }}
        >
            {children}
        </BackgroundScanContext.Provider>
    );
}
