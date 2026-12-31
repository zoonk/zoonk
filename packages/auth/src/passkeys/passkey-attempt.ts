import { isPasskeyAttemptToken } from "./passkey-attempt-contract";

/**
 * Better Auth keeps a passkey's challenge in one signed cookie, which every tab of a browser shares
 * and our apps don't keep. Whoever opens a prompt holds it as this token instead, and
 * `withPasskeyAttempt` hands it back.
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

export function withPasskeyAttempt({
  attemptToken,
  headers,
}: {
  attemptToken: string;
  headers: Headers;
}): Headers {
  const name = attemptToken.slice(0, attemptToken.indexOf("=") + 1);
  const cookies = headers.get("cookie")?.split("; ") ?? [];
  const others = cookies.filter((cookie) => !cookie.startsWith(name));

  const attempt = new Headers(headers);
  attempt.set("cookie", [...others, attemptToken].join("; "));
  return attempt;
}
