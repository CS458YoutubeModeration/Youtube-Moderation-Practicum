// src/hooks/useManagementFilters.js
import { useCallback, useMemo, useState } from "react";

/**
 * Keeps editable filter controls separate from the filters represented by the
 * currently displayed result set.
 */
export function useManagementFilters(defaultFilters, initialFilters = defaultFilters) {
    const [draftFilters, setDraftFilters] = useState(() => ({ ...initialFilters }));
    const [appliedFilters, setAppliedFilters] = useState(() => ({ ...initialFilters }));

    const updateFilter = useCallback((name, value) => {
        setDraftFilters((current) => ({ ...current, [name]: value }));
    }, []);

    const applyFilters = useCallback(() => {
        setAppliedFilters({ ...draftFilters });
    }, [draftFilters]);

    const clearFilters = useCallback(() => {
        setDraftFilters({ ...defaultFilters });
    }, [defaultFilters]);

    const isDirty = useMemo(
        () => JSON.stringify(draftFilters) !== JSON.stringify(appliedFilters),
        [draftFilters, appliedFilters]
    );

    return {
        draftFilters,
        appliedFilters,
        updateFilter,
        applyFilters,
        clearFilters,
        isDirty,
    };
}