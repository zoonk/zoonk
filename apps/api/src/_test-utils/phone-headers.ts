import { randomBytes } from "node:crypto";

const RANDOM_OCTETS = 3;

/** Each test is its own phone, so Better Auth's per-IP limits don't carry over. */
export function phoneHeaders(extra: Record<string, string> = {}) {
  return new Headers({
    "content-type": "application/json",
    "x-forwarded-for": `14.${randomBytes(RANDOM_OCTETS).join(".")}`,
    ...extra,
  });
}
