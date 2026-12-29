import { isPasskeyAttemptToken } from "./passkey-attempt-contract";
import { PASSKEY_REGISTRATION_ORIGIN } from "./relying-party";

/**
 * Better Auth keeps a passkey's challenge in a signed cookie, which our apps don't keep. They hold
 * it as this token instead, and `withPasskeyAttempt` hands it back.
 */
export function readPasskeyAttemptToken(headers: Headers): string {
  const token = headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0] ?? "")
    .find((pair) => isPasskeyAttemptToken(pair));

  if (!token) {
    throw new Error("Auth started no passkey attempt");
  }

  return token;
}

/** Better Auth takes a cookie only from a page it knows, and an app has none to name. */
export function withPasskeyAttempt({
  attemptToken,
  headers,
}: {
  attemptToken: string;
  headers: Headers;
}): Headers {
  const attempt = new Headers(headers);
  attempt.set("cookie", [headers.get("cookie"), attemptToken].filter(Boolean).join("; "));

  if (!attempt.has("origin")) {
    attempt.set("origin", PASSKEY_REGISTRATION_ORIGIN);
  }

  return attempt;
}
