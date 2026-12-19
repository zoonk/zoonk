import "server-only";
import { setUser } from "@sentry/nextjs";
import { cacheTag } from "next/cache";
import { headers } from "next/headers";
import { getUserSessionCacheTag } from "../cache/tags";

/** Resolves cookie or bearer identity; the private cache must never share sessions across requests or browsers. */
async function readSession() {
  "use cache: private";

  const [requestHeaders, { auth }] = await Promise.all([headers(), import("@zoonk/auth")]);
  const session = await auth.api.getSession({ headers: requestHeaders });

  if (session) {
    cacheTag(getUserSessionCacheTag(session.user.id));
  }

  return session;
}

/**
 * Sentry gives each request its own scope, so this request's reports, and no other's, name its
 * account, a guest's included.
 */
export async function getSession() {
  const session = await readSession();
  setUser(session ? { id: session.user.id } : null);
  return session;
}
