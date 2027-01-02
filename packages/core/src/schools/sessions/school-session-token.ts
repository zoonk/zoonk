import { createHash } from "node:crypto";

export const SCHOOL_SESSION_COOKIE = "__Host-zoonk-school";
/** How the phone app sends the same token. */
export const SCHOOL_SESSION_HEADER = "x-zoonk-school-session";

export function digestToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function readSchoolSessionToken(request: Headers): string | null {
  const sent = request.get(SCHOOL_SESSION_HEADER);

  if (sent) {
    return sent;
  }

  const cookie = request
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SCHOOL_SESSION_COOKIE}=`));

  return cookie?.slice(SCHOOL_SESSION_COOKIE.length + 1) || null;
}
