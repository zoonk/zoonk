/** Both are readable by scripts, so the prerendered login page draws them before its first paint. */

/** How this browser last logged in, on the host it logged in at: one of `LoginMethod`. */
export const LAST_LOGIN_COOKIE = "zoonk-last-login";

/** There while this browser has made or logged in with a passkey, on every app's host. */
export const PASSKEY_HINT_COOKIE = "zoonk-passkey";

/** Long past a session, which is when the login page needs them. */
export const LOGIN_HINT_SECONDS = 31_536_000;

export type LoginMethod = "apple" | "email-otp" | "google" | "passkey";
