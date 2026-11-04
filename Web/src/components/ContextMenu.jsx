// ContextMenu.jsx
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import "../styles/ContextMenu.css";

function ContextMenu({
    label = "Actions",
    items = [],
    triggerIcon = "⋮",
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const [menuPosition, setMenuPosition] = useState(null);

    const menuRef = useRef(null);
    const triggerRef = useRef(null);
    const panelRef = useRef(null);
    const itemRefs = useRef([]);

    const GAP = 4;
    const VIEWPORT_PADDING = 8;

    const closeMenu = useCallback(() => {
        setMenuOpen(false);
        setMenuPosition(null);
    }, []);


    const updateMenuPosition = useCallback(() => {
        if (!triggerRef.current || !panelRef.current) return;

        const triggerRect = triggerRef.current.getBoundingClientRect();
        const panel = panelRef.current;
        const panelRect = panel.getBoundingClientRect();

        const navbar = document.querySelector(".topbar");
        const navbarBottom = navbar
            ? navbar.getBoundingClientRect().bottom
            : 0;

        const spaceBelow =
            window.innerHeight - triggerRect.bottom - VIEWPORT_PADDING;

        const spaceAbove =
            triggerRect.top - navbarBottom - GAP;

        // Close when the trigger is outside the usable viewport.
        const triggerVisible =
            triggerRect.bottom > navbarBottom &&
            triggerRect.top < window.innerHeight &&
            triggerRect.right > 0 &&
            triggerRect.left < window.innerWidth;

        if (!triggerVisible) {
            closeMenu();
            return;
        }

        const requiredHeight = panel.scrollHeight;

        const openUpward =
            spaceBelow < requiredHeight + GAP &&
            spaceAbove > spaceBelow;

        const availableSpace = openUpward
            ? spaceAbove
            : spaceBelow;

        const maxHeight = Math.max(0, availableSpace - GAP);

        if (maxHeight < 40) {
            closeMenu();
            return;
        }

        const height = Math.min(requiredHeight, maxHeight);

        const top = openUpward
            ? triggerRect.top - height - GAP
            : triggerRect.bottom + GAP;

        const left = Math.max(
            VIEWPORT_PADDING,
            Math.min(
                triggerRect.right - panelRect.width,
                window.innerWidth - panelRect.width - VIEWPORT_PADDING
            )
        );

        setMenuPosition({
            top,
            left,
            maxHeight,
        });
    }, [closeMenu]);


    // Position immediately after rendering.
    useLayoutEffect(() => {
        if (!menuOpen) return;

        updateMenuPosition();
    }, [menuOpen, items, updateMenuPosition]);

    // Keep the menu attached to its trigger while scrolling.
    useEffect(() => {
        if (!menuOpen) return;

        window.addEventListener("scroll", updateMenuPosition, true);
        window.addEventListener("resize", updateMenuPosition);

        return () => {
            window.removeEventListener("scroll", updateMenuPosition, true);
            window.removeEventListener("resize", updateMenuPosition);
        };
    }, [menuOpen, updateMenuPosition]);

    // Handle outside clicks and keyboard dismissal.
    useEffect(() => {
        if (!menuOpen) return;

        function handleOutsideClick(event) {
            const clickedTrigger =
                menuRef.current?.contains(event.target);

            const clickedPanel =
                panelRef.current?.contains(event.target);

            if (!clickedTrigger && !clickedPanel) {
                closeMenu();
            }
        }

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                closeMenu();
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
    }, [menuOpen, items, closeMenu]);

    useEffect(() => {
        if (!menuOpen) return undefined;

        const body = document.body;
        const html = document.documentElement;

        const previousBodyOverflow = body.style.overflow;
        const previousHtmlOverflow = html.style.overflow;
        const previousBodyPaddingRight = body.style.paddingRight;

        // Preserve layout width when the scrollbar disappears.
        const scrollbarWidth =
            window.innerWidth - html.clientWidth;

        const currentPaddingRight =
            parseFloat(getComputedStyle(body).paddingRight) || 0;

        html.style.overflow = "hidden";
        body.style.overflow = "hidden";

        if (scrollbarWidth > 0) {
            body.style.paddingRight =
                `${currentPaddingRight + scrollbarWidth}px`;
        }

        return () => {
            html.style.overflow = previousHtmlOverflow;
            body.style.overflow = previousBodyOverflow;
            body.style.paddingRight = previousBodyPaddingRight;
        };
    }, [menuOpen]);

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

        const activeIndex = itemRefs.current.findIndex(
            (element) => element === document.activeElement
        );

        const currentIndex = enabledIndexes.indexOf(activeIndex);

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
                onClick={() => {
                    if (menuOpen) {
                        closeMenu();
                    } else {
                        setMenuPosition(null);
                        setMenuOpen(true);
                    }
                }}
            >
                {triggerIcon}
            </button>

            {menuOpen &&
                createPortal(
                    <div
                        ref={panelRef}
                        className="context-menu__panel"
                        role="menu"
                        aria-label={label}
                        onKeyDown={handleMenuKeyDown}
                        style={{
                            position: "fixed",
                            top: menuPosition?.top ?? 0,
                            left: menuPosition?.left ?? 0,
                            maxHeight: menuPosition?.maxHeight ?? 0,
                            visibility: menuPosition
                                ? "visible"
                                : "hidden",
                        }}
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
                    </div>,
                    document.body
                )}
        </div>
    );
}

export default ContextMenu;
