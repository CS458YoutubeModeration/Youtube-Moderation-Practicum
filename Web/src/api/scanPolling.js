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
        interval = 2000,
        onUpdate,
        signal,
    } = {}
) {
    while (true) {
        if (signal?.aborted) {
            throw new DOMException("Scan polling was cancelled.", "AbortError");
        }

        const scan = await getScanStatus(scanId);

        onUpdate?.(scan);

        if (TERMINAL_STATUSES.has(scan.status)) {
            return scan;
        }

        await delay(interval);
    }
}