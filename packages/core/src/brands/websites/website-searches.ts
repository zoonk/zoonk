import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { countOnceToday } from "../_utils/daily-count";
import { findBrandSubscription } from "../sites/subscription";

/** Past what a company connects in a day. One that doesn't pay leads to more of our work for each. */
const MAX_DAILY_SEARCHES = { paid: 30, unpaid: 3 };

function searchKey(organizationId: string): string {
  return `brand-website-search:${organizationId}`;
}

async function getDailyLimit(organizationId: string): Promise<number> {
  const subscription = await findBrandSubscription({ organizationId });
  return subscription ? MAX_DAILY_SEARCHES.paid : MAX_DAILY_SEARCHES.unpaid;
}

/** Said before someone connects or reads a website, so it never ends without a word. */
export async function hasWebsiteSearchLeft(
  organizationId: string,
  client: TransactionClient = db,
): Promise<boolean> {
  const [limit, used] = await Promise.all([
    getDailyLimit(organizationId),
    client.$count(
      tables.verifications,
      matching.verifications({
        expiresAt: { gt: new Date() },
        identifier: searchKey(organizationId),
      }),
    ),
  ]);

  return used < limit;
}

/** One search is claimed before its model call, under the lock everything about products takes. */
export async function claimWebsiteSearch(organizationId: string): Promise<boolean> {
  const limit = await getDailyLimit(organizationId);

  return db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);
    return countOnceToday(tx, { key: searchKey(organizationId), limit });
  });
}
