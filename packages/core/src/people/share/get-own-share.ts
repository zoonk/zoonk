import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import encodeQR from "qr";
import { getPersonCacheTag, getUserSessionCacheTag } from "../../cache/tags";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { getSession } from "../../users/get-session";
import { IS_PUBLIC_PERSON } from "../_utils/page-rows";
import { getPersonAddress, getPersonSiteAddress } from "../addresses/person-addresses";
import { type OwnPageRefusal } from "../profile/get-own-page";
import { type OwnShare } from "./contract";

/** High correction, so it still reads with their face over the middle. */
function toCode(url: string): string[] {
  const rows = encodeQR(url, "raw", { border: 0, ecc: "high" });
  return rows.map((row) => row.map((isDark) => (isDark ? "1" : "0")).join(""));
}

/**
 * The address to hand someone, and its code. `private` while nobody else could open it. Both
 * addresses lead to the same page, and Zoonk's stays theirs after a subscription ends.
 */
export async function getOwnShare(): Promise<
  OwnPageRefusal | { share: OwnShare; status: "ready" } | { status: "private" }
> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (session.user.isAnonymous) {
    return { status: "accountNeeded" };
  }

  const userId = session.user.id;
  cacheTag(getPersonCacheTag(userId), getUserSessionCacheTag(userId));

  const [user, subscription] = await Promise.all([
    db.query.users.findFirst({
      columns: { username: true },
      where: { AND: [IS_PUBLIC_PERSON], id: userId },
    }),
    readActiveSubscription(userId),
  ]);

  if (!user?.username) {
    return { status: "private" };
  }

  const site = subscription ? getPersonSiteAddress(user.username) : null;
  const address = site ?? getPersonAddress(user.username);
  return { share: { address, code: toCode(address.url) }, status: "ready" };
}
