const SESSION_KEY = "moderationSession";

export async function getSession() {
    const result = await chrome.storage.session.get(SESSION_KEY);
    return result[SESSION_KEY] ?? null;
}

export async function setSession(session) {
    await chrome.storage.session.set({
        [SESSION_KEY]: session
    });
}

export async function clearSession() {
    await chrome.storage.session.remove(SESSION_KEY);
}

export async function updateSession(updates) {
    const session = await getSession();

    if (!session) {
        return null;
    }

    const updated = {
        ...session,
        ...updates
    };

    await setSession(updated);

    return updated;
}