function findComment(commentId) {
    const selectors = [
        `ytd-comment-thread-renderer #${CSS.escape(commentId)}`,
        `ytd-comment-renderer #${CSS.escape(commentId)}`,
        `#${CSS.escape(commentId)}`
    ];

    for (const selector of selectors) {
        const element = document.querySelector(selector);

        if (element) {
            return element.closest(
                "ytd-comment-thread-renderer, ytd-comment-renderer"
            ) ?? element;
        }
    }

    return null;
}

function highlightComment(commentId) {
    const comment = findComment(commentId);

    if (!comment) {
        return false;
    }

    comment.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });

    comment.style.outline = "3px solid #c30027";
    comment.style.outlineOffset = "4px";

    return true;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "HIGHLIGHT_COMMENT") {
        sendResponse({
            success: highlightComment(message.commentId)
        });
    }
});