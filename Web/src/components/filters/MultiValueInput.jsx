// src/components/filters/MultiValueInput.jsx
import { useState } from "react";
import FilterOperator from "./FilterOperator";

export default function MultiValueInput({
    label,
    values = [],
    onChange,
    placeholder = "Type a value and press Enter",
    inputType = "text",
    operator,
    onOperatorChange,
    disabledOperators = [],
    controls = null,
    inputDisabled = false,
}) {
    const [entry, setEntry] = useState("");

    function addValues(raw) {
        if (inputDisabled) return;

        const additions = raw
            .split(/[,\n]/)
            .map((value) => value.trim())
            .filter(Boolean);

        if (!additions.length) return;

        const seen = new Set(
            values.map((value) => value.toLocaleLowerCase())
        );

        const next = [...values];

        for (const value of additions) {
            const normalized = value.toLocaleLowerCase();

            if (!seen.has(normalized)) {
                next.push(value);
                seen.add(normalized);
            }
        }

        onChange(next);
        setEntry("");
    }

    function removeValue(index) {
        onChange(values.filter((_, valueIndex) => valueIndex !== index));
    }

    return (
        <div className="management-field management-multivalue">
            <span>{label}</span>

            <div
                className={`management-multivalue__control${inputDisabled ? " is-disabled" : ""
                    }`}
            >
                <div className="management-multivalue__tokens">
                    {values.map((value, index) => (
                        <span
                            className="management-pill"
                            key={`${value}-${index}`}
                        >
                            <span>{value}</span>

                            <button
                                type="button"
                                aria-label={`Remove ${value}`}
                                onClick={() => removeValue(index)}
                            >
                                ×
                            </button>
                        </span>
                    ))}

                    {values.length === 0 && (
                        <span className="management-multivalue__empty">
                            No terms added
                        </span>
                    )}
                </div>

                <input
                    className="management-multivalue__input"
                    type={inputType}
                    value={entry}
                    disabled={inputDisabled}
                    placeholder={
                        inputDisabled
                            ? "Unavailable while the other ID filter is in use"
                            : placeholder
                    }
                    onChange={(event) => {
                        const next = event.target.value;

                        if (next.includes(",") || next.includes("\n")) {
                            addValues(next);
                        } else {
                            setEntry(next);
                        }
                    }}
                    onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === ",") {
                            event.preventDefault();
                            addValues(entry);
                        } else if (
                            event.key === "Backspace" &&
                            !entry &&
                            values.length
                        ) {
                            removeValue(values.length - 1);
                        }
                    }}
                    onPaste={(event) => {
                        const pasted =
                            event.clipboardData.getData("text");

                        if (/[,\n]/.test(pasted)) {
                            event.preventDefault();
                            addValues(pasted);
                        }
                    }}
                />
            </div>

            {(operator || controls) && (
                <div className="management-multivalue__options">
                    {operator && onOperatorChange && (
                        <FilterOperator
                            value={operator}
                            onChange={onOperatorChange}
                            disabledOptions={disabledOperators}
                            label={`${label} matching operator`}
                        />
                    )}

                    {controls && (
                        <div className="management-multivalue__extra-controls">
                            {controls}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}