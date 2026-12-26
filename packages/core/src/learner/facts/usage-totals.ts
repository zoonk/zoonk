import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getAllowanceCacheTag, getGoalsCacheTag } from "../../cache/tags";
import { type UsageTotals, loadUsageTotals } from "../../entitlements/_utils/usage-counts";
import { getRequestInstant } from "./request-instant";

/** GET-only fact; a claim counts fresh under the learner's lock. */
export async function readUsageTotals(
  userId: string,
  sponsorId: string | null,
): Promise<UsageTotals> {
  "use cache: private";

  // The totals count the learner's active goals too.
  cacheTag(getAllowanceCacheTag(userId), getGoalsCacheTag(userId));

  return loadUsageTotals({
    client: db,
    includeReservations: false,
    now: await getRequestInstant(),
    sponsorId,
    userId,
  });
}
