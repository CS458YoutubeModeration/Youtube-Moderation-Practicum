// src/components/filters/FilterOperator.jsx
const OPERATORS = ["AND", "OR", "NOT"];

export default function FilterOperator({
    value,
    onChange,
    label = "Match terms",
}) {
    return (
        <div
            className="management-filter-operator"
            role="group"
            aria-label={label}
        >
            {OPERATORS.map((operator) => (
                <button
                    key={operator}
                    type="button"
                    className={
                        value === operator
                            ? "management-filter-operator__option is-active"
                            : "management-filter-operator__option"
                    }
                    aria-pressed={value === operator}
                    onClick={() => onChange(operator)}
                >
                    {operator}
                </button>
            ))}
        </div>
    );
}