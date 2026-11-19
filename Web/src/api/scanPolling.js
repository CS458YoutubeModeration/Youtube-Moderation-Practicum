// src/api/scanPolling.js
import { getScanStatus } from "./scans";

const TERMINAL_STATUSES = new Set([
    "completed",
    "partially_completed",
    "failed",
]);

const delay = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function waitForScan(
    scanId,
    {
        workspaceId,
        interval = 2000,
        onUpdate,
        signal,
    } = {}
) {
    if (!workspaceId) {
        throw new Error("A workspace ID is required to poll scan status.");
    }

    while (true) {
        if (signal?.aborted) {
            throw new DOMException(
                "Scan polling was cancelled.",
                "AbortError"
            );
        }

        const scan = await getScanStatus(scanId, workspaceId);

        onUpdate?.(scan);

        if (TERMINAL_STATUSES.has(scan.status)) {
            return scan;
        }

        await delay(interval);
    }
}