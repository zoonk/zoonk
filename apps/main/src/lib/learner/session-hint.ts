import { NO_SESSION_HINT, SESSION_HINT, SESSION_HINT_COOKIE } from "@zoonk/auth/session-hint";
import { readCookie } from "@zoonk/utils/cookies";

/** It only says whether reading the learner summary can find anyone; the summary's own read decides who. */
export function getSessionHint(): "none" | "session" | "unknown" {
  const value = readCookie(SESSION_HINT_COOKIE);

  if (value === SESSION_HINT) {
    return "session";
  }

  return value === NO_SESSION_HINT ? "none" : "unknown";
}

export function hasSessionHint(): boolean {
  return getSessionHint() === "session";
}

export const SIGNED_IN_ATTRIBUTE = "data-signed-in";

/**
 * The page marks the document from the cookie once, as it loads. The store can hold a visitor
 * while the cookie still says a session (it reads again then), so the cookie keeps the mark.
 */
export function markSession(held: boolean): void {
  document.documentElement.toggleAttribute(SIGNED_IN_ATTRIBUTE, held || hasSessionHint());
}
