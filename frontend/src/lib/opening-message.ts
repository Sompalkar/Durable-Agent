"use client";

/**
 * The first message of a session, handed from the launcher to the session view.
 *
 * The launcher creates the session and then navigates away, so it cannot be the
 * one to send the turn — the page owning the SSE stream is about to unmount,
 * and every event would be dropped. Instead the text is left here and claimed
 * on the other side.
 *
 * Session storage rather than a query string: the task is prose, often long and
 * occasionally private, and neither belongs in a URL that gets logged and
 * shared. It is also per-tab and cleared when the tab closes, which is exactly
 * the lifetime of the handover.
 */

const PREFIX = "da-opening:";

export function rememberOpeningMessage(sessionId: string, message: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PREFIX + sessionId, message);
  } catch {
    // Private browsing and blocked storage both throw. The session still opens;
    // the user retypes. Losing the handover must never lose the session.
  }
}

/**
 * Take the pending message, if there is one.
 *
 * Removing it as it is read is the point: a reload must not send the same turn
 * a second time.
 */
export function claimOpeningMessage(sessionId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const key = PREFIX + sessionId;
    const message = window.sessionStorage.getItem(key);
    if (message) window.sessionStorage.removeItem(key);
    return message;
  } catch {
    return null;
  }
}
