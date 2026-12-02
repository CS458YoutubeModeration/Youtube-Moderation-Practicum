import { useContext } from "react";
import { BackgroundScanContext } from "../contexts/BackgroundScanContext";

export function useBackgroundScans() {
    const context = useContext(BackgroundScanContext);

    if (!context) {
        throw new Error(
            "useBackgroundScans must be used within BackgroundScanProvider"
        );
    }

    return context;
}
