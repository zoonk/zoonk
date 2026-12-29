/**
 * How this browser last logged in, one of `LoginMethod`, on the host it logged in at. Readable by
 * scripts, so the prerendered login page draws it before its first paint.
 */
export const LAST_LOGIN_COOKIE = "zoonk-last-login";

/** Long past a session, which is when the login page needs it. */
export const LAST_LOGIN_SECONDS = 31_536_000;

export type LoginMethod = "apple" | "email-otp" | "google" | "microsoft" | "passkey";
