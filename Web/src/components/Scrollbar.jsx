
import { useCallback, useEffect, useRef, useState } from "react";
import "../styles/Scrollbar.css";

const MIN_THUMB_HEIGHT = 32;

function Scrollbar() {
    const [scrollbar, setScrollbar] = useState({
        visible: false,
        thumbHeight: 0,
        thumbTop: 0,
        trackHeight: 0,
    });

    const [navbarHeight, setNavbarHeight] = useState(0);

    const trackRef = useRef(null);
    const thumbRef = useRef(null);
    const dragRef = useRef(null);

    const updateScrollbar = useCallback(() => {
        const viewportHeight = window.innerHeight;
        const documentHeight = Math.max(
            document.documentElement.scrollHeight,
            document.body.scrollHeight,
        );

        const trackHeight = Math.max(
            0,
            window.innerHeight - navbarHeight
        );
        const scrollableHeight = documentHeight - viewportHeight;

        if (scrollableHeight <= 0 || trackHeight <= 0) {
            setScrollbar({
                visible: false,
                thumbHeight: 0,
                thumbTop: 0,
                trackHeight,
            });
            return;
        }

        const thumbHeight = Math.max(
            MIN_THUMB_HEIGHT,
            (viewportHeight / documentHeight) * trackHeight,
        );

        const maxThumbTop = trackHeight - thumbHeight;
        const scrollRatio =
            window.scrollY / scrollableHeight;

        const thumbTop = scrollRatio * maxThumbTop;

        setScrollbar({
            visible: true,
            thumbHeight,
            thumbTop,
            trackHeight,
        });
    }, [navbarHeight]);

    useEffect(() => {
        updateScrollbar();

        window.addEventListener("scroll", updateScrollbar, {
            passive: true,
        });
        window.addEventListener("resize", updateScrollbar);

        const resizeObserver = new ResizeObserver(updateScrollbar);

        resizeObserver.observe(document.documentElement);
        resizeObserver.observe(document.body);

        return () => {
            window.removeEventListener("scroll", updateScrollbar);
            window.removeEventListener("resize", updateScrollbar);
            resizeObserver.disconnect();
        };
    }, [updateScrollbar]);

    useEffect(() => {
        const navbar = document.querySelector(".topbar");

        if (!navbar) return;

        const updateNavbarHeight = () => {
            setNavbarHeight(navbar.getBoundingClientRect().bottom);
        };

        updateNavbarHeight();

        const observer = new ResizeObserver(updateNavbarHeight);
        observer.observe(navbar);

        window.addEventListener("resize", updateNavbarHeight);

        return () => {
            observer.disconnect();
            window.removeEventListener("resize", updateNavbarHeight);
        };
    }, []);

    const scrollToThumbPosition = useCallback((thumbTop) => {
        const documentHeight = Math.max(
            document.documentElement.scrollHeight,
            document.body.scrollHeight,
        );

        const viewportHeight = window.innerHeight;
        const scrollableHeight = documentHeight - viewportHeight;

        const maxThumbTop =
            scrollbar.trackHeight - scrollbar.thumbHeight;

        if (maxThumbTop <= 0) return;

        const ratio = thumbTop / maxThumbTop;

        window.scrollTo({
            top: ratio * scrollableHeight,
            behavior: "instant",
        });
    }, [scrollbar.trackHeight, scrollbar.thumbHeight]);

    const handlePointerDown = (event) => {
        if (event.button !== 0) return;

        event.preventDefault();

        const thumb = thumbRef.current;
        if (!thumb) return;

        dragRef.current = {
            pointerId: event.pointerId,
            startY: event.clientY,
            startThumbTop: scrollbar.thumbTop,
        };

        thumb.setPointerCapture(event.pointerId);
    };

    const handlePointerMove = (event) => {
        if (!dragRef.current) return;

        const deltaY =
            event.clientY - dragRef.current.startY;

        const newThumbTop = Math.max(
            0,
            Math.min(
                scrollbar.trackHeight - scrollbar.thumbHeight,
                dragRef.current.startThumbTop + deltaY,
            ),
        );

        scrollToThumbPosition(newThumbTop);
    };

    const handlePointerUp = () => {
        dragRef.current = null;
    };

    const handleTrackClick = (event) => {
        if (event.target !== trackRef.current) return;

        const trackRect =
            trackRef.current.getBoundingClientRect();

        const clickPosition =
            event.clientY - trackRect.top;

        const thumbTop =
            clickPosition - scrollbar.thumbHeight / 2;

        const clampedThumbTop = Math.max(
            0,
            Math.min(
                scrollbar.trackHeight - scrollbar.thumbHeight,
                thumbTop,
            ),
        );

        scrollToThumbPosition(clampedThumbTop);
    };

    if (!scrollbar.visible) return null;

    return (
        <div
            ref={trackRef}
            className="custom-scrollbar"
            style={{
                top: `${navbarHeight}px`,
                height: `${Math.max(0, window.innerHeight - navbarHeight)}px`,
            }}
            onPointerDown={handleTrackClick}
            aria-hidden="true"
        >
            <div
                ref={thumbRef}
                className="custom-scrollbar__thumb"
                style={{
                    height: `${scrollbar.thumbHeight}px`,
                    transform: `translateY(${scrollbar.thumbTop}px)`,
                }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onLostPointerCapture={handlePointerUp}
            />
        </div>
    );
}

export default Scrollbar;
