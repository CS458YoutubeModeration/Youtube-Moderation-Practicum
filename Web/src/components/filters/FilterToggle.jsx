// src/components/filters/FilterToggle.jsx
export default function FilterToggle({
    active,
    onClick,
    children,
    disabled = false,
}) {
    return (
        <button
            type="button"
            className={`management-filter-toggle${active ? " is-active" : ""}`}
            aria-pressed={active}
            disabled={disabled}
            onClick={onClick}
        >
            {children}
        </button>
    );
}