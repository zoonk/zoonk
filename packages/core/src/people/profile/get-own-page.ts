import "server-only";
import { cacheTag } from "next/cache";
import {
  getCertificatesCacheTag,
  getPersonCacheTag,
  getUserProgressCacheTag,
  getUserSessionCacheTag,
} from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { loadOwnPage } from "./_utils/own-page";
import { type OwnPage } from "./contract";

/** A guest has no page until they have an account. */
export type OwnPageRefusal = { status: "accountNeeded" | "unauthorized" };

export type OwnPageResult = OwnPageRefusal | { page: OwnPage; status: "ready" };

export async function getOwnPage(): Promise<OwnPageResult> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (session.user.isAnonymous) {
    return { status: "accountNeeded" };
  }

  const userId = session.user.id;

  cacheTag(
    getCertificatesCacheTag(userId),
    getPersonCacheTag(userId),
    getUserProgressCacheTag(userId),
    getUserSessionCacheTag(userId),
  );

  return { page: await loadOwnPage(userId), status: "ready" };
}
