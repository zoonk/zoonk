import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import encodeQR from "qr";
import { getPersonCacheTag, getUserSessionCacheTag } from "../../cache/tags";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { IS_PUBLIC_PERSON } from "../_utils/page-rows";
import { findSiteAddress } from "../addresses/find-site-address";
import { getPersonAddress } from "../addresses/person-addresses";
import { readPageOwner } from "../profile/_utils/page-owner";
import { type OwnPageRefusal } from "../profile/write-result";
import { type OwnShare } from "./contract";

/**
 * The least correction that still reads with their face over the middle: low fails half the time, and
 * anything higher only packs more squares in.
 */
function toCode(url: string): string[] {
  // The library draws a border of at least one square, which isn't part of the code.
  const rows = encodeQR(url, "raw", { border: 1, ecc: "medium" }).slice(1, -1);

  return rows.map((row) =>
    row
      .slice(1, -1)
      .map((isDark) => (isDark ? "1" : "0"))
      .join(""),
  );
}

/**
 * The address to hand someone, and its code. `private` while nobody else could open it. Both
 * addresses lead to the same page, and Zoonk's stays theirs after a subscription ends.
 */
export async function getOwnShare(): Promise<
  OwnPageRefusal | { share: OwnShare; status: "ready" } | { status: "private" }
> {
  "use cache: private";

  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;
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

  const site = subscription ? await findSiteAddress({ userId, username: user.username }) : null;
  const address = site ?? getPersonAddress(user.username);
  return { share: { address, code: toCode(address.url) }, status: "ready" };
}
