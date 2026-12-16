import "server-only";
import { cacheTag } from "next/cache";
import { headers } from "next/headers";
import { getUserSessionCacheTag } from "../cache/tags";

/**
 * Resolves cookie or bearer identity; the private cache must never share sessions across requests or
 * browsers. The auth server loads with a server's first session read: a statically imported one puts
 * its plugins, Stripe and passkeys in every page and route that can reach a reader, public ones too.
 */
export async function getSession() {
  "use cache: private";

  const [requestHeaders, { auth }] = await Promise.all([headers(), import("@zoonk/auth")]);
  const session = await auth.api.getSession({ headers: requestHeaders });

  if (session) {
    cacheTag(getUserSessionCacheTag(session.user.id));
  }

  return session;
}
