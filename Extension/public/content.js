const COMMENT_CONTAINER_SELECTOR = [
    "ytd-comment-thread-renderer",
    "ytd-comment-renderer",
    "ytcp-comment-thread",
    "ytcp-comment"
].join(",");
const REVIEW_MODE_CLASS = "channelside-comment-review";
const REVIEW_MODE_STYLE_ID = "channelside-comment-review-styles";
const REVIEW_MODE_HIDE_SELECTOR = [
    "#masthead-container",
    "ytd-mini-guide-renderer",
    "ytd-feed-filter-chip-bar-renderer",
    "#player",
    "#player-container",
    "#player-container-outer",
    "#player-container-inner",
    "ytd-player",
    "#secondary",
    "#title",
    "#top-row",
    "#bottom-row",
    "#info",
    "#meta",
    "ytd-watch-metadata",
    "ytd-video-primary-info-renderer",
    "ytd-video-owner-renderer",
    "#chat-container",
    "#panels-full-bleed-container",
    "#related"
].join(",");

const recentActions = new Map();
const observedVideos = new WeakSet();
const hiddenFocusElements = new Map();
let lastCommentId = null;
let pendingConfirmation = null;
let reviewModeOverride = null;
let reviewModeEnabled = false;
let pauseCheckTimer = null;
let pauseVideoInterval = null;

const REVIEW_MODE_STYLES = `
    html.${REVIEW_MODE_CLASS} #masthead-container,
    html.${REVIEW_MODE_CLASS} ytd-mini-guide-renderer,
    html.${REVIEW_MODE_CLASS} ytd-feed-filter-chip-bar-renderer,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #player,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #player-container,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #secondary,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #primary #title,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #primary #top-row,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #primary #bottom-row,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #primary #info,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #primary #meta,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy ytd-watch-metadata,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy ytd-video-primary-info-renderer,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy ytd-video-owner-renderer,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #chat-container,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #panels-full-bleed-container,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #related {
        display: none !important;
    }

    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #columns {
        display: block !important;
    }

    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #primary,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #primary-inner {
        width: 100% !important;
        max-width: none !important;
    }

    html.${REVIEW_MODE_CLASS} ytd-watch-flexy #comments,
    html.${REVIEW_MODE_CLASS} ytd-watch-flexy ytd-comments {
        display: block !important;
        visibility: visible !important;
    }
`;

function getElementPath(event) {
    return event.composedPath().filter(
        element => element instanceof Element
    );
}

function isCommentId(value) {
    return typeof value === "string" && /^[A-Za-z0-9_-]{10,}$/.test(value);
}

function getCommentIdFromUrl(value) {
    try {
        const url = new URL(value, location.href);
        const candidate =
            url.searchParams.get("lc") ||
            url.searchParams.get("commentId") ||
            url.searchParams.get("comment_id");
        return isCommentId(candidate) ? candidate : null;
    } catch {
        return null;
    }
}

lastCommentId = getCommentIdFromUrl(location.href);

function addReviewModeStyles() {
    if (document.getElementById(REVIEW_MODE_STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = REVIEW_MODE_STYLE_ID;
    style.textContent = REVIEW_MODE_STYLES;
    (document.head || document.documentElement).append(style);
}

function getElementsAcrossOpenShadowRoots(selector) {
    const matches = new Set();
    const roots = [document];
    const visitedRoots = new Set();

    while (roots.length) {
        const root = roots.pop();
        if (visitedRoots.has(root)) continue;
        visitedRoots.add(root);

        root.querySelectorAll(selector).forEach(element => matches.add(element));
        root.querySelectorAll("*").forEach(element => {
            if (element.shadowRoot) roots.push(element.shadowRoot);
        });
    }

    return [...matches];
}

function hideFocusElement(element) {
    if (!hiddenFocusElements.has(element)) {
        hiddenFocusElements.set(element, {
            display: element.style.getPropertyValue("display"),
            priority: element.style.getPropertyPriority("display")
        });
    }

    element.style.setProperty("display", "none", "important");
}

function restoreFocusElements() {
    for (const [element, original] of hiddenFocusElements) {
        if (original.display) {
            element.style.setProperty("display", original.display, original.priority);
        } else {
            element.style.removeProperty("display");
        }
    }
    hiddenFocusElements.clear();
}

function pauseVideoPlayers() {
    if (!reviewModeEnabled) return;

    getElementsAcrossOpenShadowRoots("#movie_player").forEach(youtubePlayer => {
        if (typeof youtubePlayer.pauseVideo !== "function") return;

        try {
            youtubePlayer.pauseVideo();
        } catch {
            // YouTube can replace the player while a page is navigating.
        }
    });

    getElementsAcrossOpenShadowRoots("video").forEach(video => {
        video.pause();
        video.autoplay = false;

        if (!observedVideos.has(video)) {
            observedVideos.add(video);
            video.addEventListener("play", () => {
                if (reviewModeEnabled) video.pause();
            }, true);
        }
    });
}

function setReviewMode(enabled) {
    reviewModeEnabled = enabled;
    document.documentElement.classList.toggle(REVIEW_MODE_CLASS, enabled);

    if (enabled) {
        addReviewModeStyles();
        applyReviewLayout();
        if (!pauseVideoInterval) {
            pauseVideoInterval = setInterval(pauseVideoPlayers, 500);
        }
    } else if (pauseVideoInterval) {
        clearInterval(pauseVideoInterval);
        pauseVideoInterval = null;
        restoreFocusElements();
        if (pauseCheckTimer) {
            clearTimeout(pauseCheckTimer);
            pauseCheckTimer = null;
        }
    }
}

function syncReviewMode() {
    const url = new URL(location.href);
    const shouldEnable = reviewModeOverride ?? (
        url.hostname === "www.youtube.com" &&
        url.pathname === "/watch" &&
        Boolean(url.searchParams.get("lc"))
    );
    setReviewMode(shouldEnable);
}

function scheduleVideoPause() {
    if (!reviewModeEnabled || pauseCheckTimer) return;

    pauseCheckTimer = setTimeout(() => {
        pauseCheckTimer = null;
        applyReviewLayout();
    }, 100);
}

function applyReviewLayout() {
    if (!reviewModeEnabled) return;

    pauseVideoPlayers();
    getElementsAcrossOpenShadowRoots(REVIEW_MODE_HIDE_SELECTOR)
        .forEach(hideFocusElement);
}

const reviewModeObserver = new MutationObserver(scheduleVideoPause);
reviewModeObserver.observe(document.documentElement, {
    childList: true,
    subtree: true
});

document.addEventListener("play", event => {
    if (reviewModeEnabled && event.target instanceof HTMLVideoElement) {
        event.target.pause();
    }
}, true);

function getCommentId(event, path) {
    for (const element of path) {
        const fromLink =
            element instanceof HTMLAnchorElement
                ? getCommentIdFromUrl(element.href)
                : null;
        if (fromLink) return fromLink;

        for (const name of ["data-comment-id", "data-thread-id", "comment-id"]) {
            const candidate = element.getAttribute(name);
            if (isCommentId(candidate)) return candidate;
        }

        const commentId = element.getAttribute("comment-id");
        if (isCommentId(commentId)) return commentId;

        if (element.matches(COMMENT_CONTAINER_SELECTOR)) {
            const elementId = element.getAttribute("id");
            if (isCommentId(elementId)) return elementId;

            for (const propertyName of ["commentId", "comment-id", "threadId"]) {
                const candidate = element[propertyName];
                if (isCommentId(candidate)) return candidate;
            }
        }
    }

    const target = event.target instanceof Element ? event.target : null;
    const container = target?.closest(COMMENT_CONTAINER_SELECTOR);
    if (container) {
        const link = container.querySelector('a[href*="lc="]');
        const fromLink = link ? getCommentIdFromUrl(link.href) : null;
        if (fromLink) return fromLink;

        for (const name of ["data-comment-id", "data-thread-id", "comment-id"]) {
            const candidate = container.getAttribute(name);
            if (isCommentId(candidate)) return candidate;
        }
    }

    return null;
}

function getActionLabel(path) {
    const labels = [];

    for (const element of path) {
        const role = element.getAttribute("role");
        if (
            role === "button" ||
            role === "menuitem" ||
            role === "option" ||
            element instanceof HTMLButtonElement ||
            element.localName.endsWith("-button") ||
            element.localName.includes("menu-item") ||
            element.localName === "tp-yt-paper-icon-button"
        ) {
            labels.push(
                element.getAttribute("aria-label"),
                element.getAttribute("title"),
                element.getAttribute("data-tooltip-text"),
                element.innerText
            );
        }
    }

    return labels.filter(Boolean).join(" ").replace(/\s+/g, " ").trim().toLowerCase();
}

function getModerationAction(label) {
    if (/\bhide\s+(?:user|commenter)\b|hide user from channel/.test(label)) {
        return "hide_commenter";
    }

    if (
        /\bremove\b|\bdelete\b/.test(label) &&
        !/heart|reply|pin/.test(label)
    ) {
        return "remove_comment";
    }

    if (
        /approve/.test(label) &&
        /always|automatically|future comments|from this user/.test(label)
    ) {
        return "auto_approve";
    }

    if (/\bheart\b/.test(label) && !/remove heart|unheart|hearted/.test(label)) {
        return "heart_comment";
    }

    if (/\blike\b/.test(label) && !/unlike|liked/.test(label)) {
        return "like_comment";
    }

    return null;
}

function isConfirmationDialog(element) {
    return (
        element.getAttribute("role") === "dialog" ||
        element.localName.includes("confirmation-dialog") ||
        element.localName === "tp-yt-paper-dialog"
    );
}

function hasVisibleConfirmation(action) {
    const terms = action === "hide_commenter"
        ? /hide|block/ 
        : /remove|delete/;
    return [...document.querySelectorAll(
        '[role="dialog"], ytcp-confirmation-dialog, tp-yt-paper-dialog'
    )].some(dialog =>
        dialog.getClientRects().length > 0 && terms.test(dialog.innerText || "")
    );
}

function sendModerationAction(commentId, action) {
    chrome.runtime.sendMessage({
        type: "YOUTUBE_COMMENT_ACTION",
        commentId,
        action
    }).catch(() => {});
}

document.addEventListener("click", event => {
    const path = getElementPath(event);
    const eventCommentId = getCommentId(event, path);
    if (eventCommentId) lastCommentId = eventCommentId;

    const label = getActionLabel(path);
    const inDialog = path.some(isConfirmationDialog);

    if (pendingConfirmation && inDialog) {
        if (/\bcancel\b|\bnever mind\b|\bclose\b/.test(label)) {
            clearTimeout(pendingConfirmation.timerId);
            pendingConfirmation = null;
            return;
        }

        const confirmationWord = pendingConfirmation.action === "hide_commenter"
            ? /\bhide\b|\bblock\b/
            : /\bremove\b|\bdelete\b/;
        if (confirmationWord.test(label)) {
            clearTimeout(pendingConfirmation.timerId);
            sendModerationAction(
                pendingConfirmation.commentId,
                pendingConfirmation.action
            );
            pendingConfirmation = null;
            return;
        }
    } else if (
        pendingConfirmation &&
        !inDialog &&
        hasVisibleConfirmation(pendingConfirmation.action)
    ) {
        clearTimeout(pendingConfirmation.timerId);
        pendingConfirmation = null;
    }

    const action = getModerationAction(label);
    if (!action) return;

    const target = event.target instanceof Element ? event.target : null;
    const insideComment = Boolean(target?.closest(COMMENT_CONTAINER_SELECTOR));
    const commentId = eventCommentId || (insideComment ? null : lastCommentId);
    if (!commentId) return;

    const actionKey = `${commentId}:${action}`;
    const previousTime = recentActions.get(actionKey) || 0;
    if (Date.now() - previousTime < 1200) return;

    recentActions.set(actionKey, Date.now());

    if (action === "hide_commenter" || action === "remove_comment") {
        const pending = { action, commentId, timerId: null };
        pending.timerId = setTimeout(() => {
            if (pendingConfirmation !== pending) return;
            if (hasVisibleConfirmation(action)) return;
            pendingConfirmation = null;
            sendModerationAction(commentId, action);
        }, 450);
        pendingConfirmation = pending;
        return;
    }

    sendModerationAction(commentId, action);
}, true);

document.addEventListener("yt-navigate-finish", () => {
    reviewModeOverride = null;
    const commentId = getCommentIdFromUrl(location.href);
    if (commentId) lastCommentId = commentId;
    syncReviewMode();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "ENTER_COMMENT_REVIEW_MODE") {
        reviewModeOverride = true;
        syncReviewMode();
        sendResponse({ success: true });
        return;
    }

    if (message.type === "EXIT_COMMENT_REVIEW_MODE") {
        reviewModeOverride = false;
        syncReviewMode();
        sendResponse({ success: true });
        return;
    }

    if (message.type !== "HIGHLIGHT_COMMENT") return;

    const escapedId = CSS.escape(message.commentId);
    const comment = document.querySelector(
        `ytd-comment-thread-renderer #${escapedId}, ytd-comment-renderer #${escapedId}, #${escapedId}`
    );

    if (comment) {
        const container = comment.closest(COMMENT_CONTAINER_SELECTOR) || comment;
        container.scrollIntoView({ behavior: "smooth", block: "center" });
        container.style.outline = "3px solid #c30027";
        container.style.outlineOffset = "4px";
    }

    sendResponse({ success: Boolean(comment) });
});

syncReviewMode();
