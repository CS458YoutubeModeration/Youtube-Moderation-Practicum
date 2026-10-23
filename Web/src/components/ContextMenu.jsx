
import { useEffect, useRef, useState } from "react";
import "../styles/ContextMenu.css";

function ContextMenu({
    label = "Actions",
    items = [],
    triggerIcon = "⋮",
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);
    const triggerRef = useRef(null);
    const itemRefs = useRef([]);

    useEffect(() => {
        if (!menuOpen) return;

        function handleOutsideClick(event) {
            if (
                menuRef.current &&
                !menuRef.current.contains(event.target)
            ) {
                setMenuOpen(false);
            }
        }

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                setMenuOpen(false);
                triggerRef.current?.focus();
            }
        }

        document.addEventListener("pointerdown", handleOutsideClick);
        document.addEventListener("keydown", handleKeyDown);

        const firstEnabledIndex = items.findIndex(
            (item) => !item.disabled
        );

        if (firstEnabledIndex !== -1) {
            itemRefs.current[firstEnabledIndex]?.focus();
        }

        return () => {
            document.removeEventListener(
                "pointerdown",
                handleOutsideClick
            );
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [menuOpen, items]);

    function closeMenu() {
        setMenuOpen(false);
    }

    function handleItemClick(item) {
        if (item.disabled) return;

        closeMenu();
        item.onClick?.();
    }

    function handleMenuKeyDown(event) {
        const enabledIndexes = items
            .map((item, index) => (!item.disabled ? index : -1))
            .filter((index) => index !== -1);

        if (enabledIndexes.length === 0) return;

        const currentIndex = enabledIndexes.indexOf(
            itemRefs.current.findIndex(
                (element) => element === document.activeElement
            )
        );

        let nextIndex;

        switch (event.key) {
            case "ArrowDown":
                nextIndex =
                    enabledIndexes[
                    (currentIndex + 1) % enabledIndexes.length
                    ];
                break;

            case "ArrowUp":
                nextIndex =
                    enabledIndexes[
                    (currentIndex - 1 + enabledIndexes.length) %
                    enabledIndexes.length
                    ];
                break;

            case "Home":
                nextIndex = enabledIndexes[0];
                break;

            case "End":
                nextIndex = enabledIndexes[enabledIndexes.length - 1];
                break;

            case "Tab":
                closeMenu();
                return;

            default:
                return;
        }

        event.preventDefault();
        itemRefs.current[nextIndex]?.focus();
    }

    return (
        <div className="context-menu" ref={menuRef}>
            <button
                ref={triggerRef}
                type="button"
                className="context-menu__trigger"
                aria-label={label}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
            >
                {triggerIcon}
            </button>

            {menuOpen && (
                <div
                    className="context-menu__panel"
                    role="menu"
                    aria-label={label}
                    onKeyDown={handleMenuKeyDown}
                >
                    {items.map((item, index) => (
                        <button
                            key={item.id ?? item.label}
                            ref={(element) => {
                                itemRefs.current[index] = element;
                            }}
                            type="button"
                            role="menuitem"
                            className={[
                                "context-menu__item",
                                item.variant === "danger"
                                    ? "context-menu__item--danger"
                                    : "",
                            ]
                                .filter(Boolean)
                                .join(" ")}
                            disabled={item.disabled}
                            onClick={() => handleItemClick(item)}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export default ContextMenu;
