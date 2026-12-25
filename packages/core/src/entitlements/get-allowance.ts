import "server-only";
import { cacheTag } from "next/cache";
import { getUserSubscriptionCacheTag } from "../cache/tags";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readUsageTotals } from "../learner/facts/usage-totals";
import { toAllowance, toShownAllowance } from "./_utils/allowance-view";
import { readEntitlementViewer } from "./_utils/entitlement-viewer";
import { type Allowance } from "./contract";

/**
 * Returns null without a session. A company's site gets what its screens draw: a limit once few uses
 * are left, never how much someone uses elsewhere.
 */
export async function getAllowance(): Promise<Allowance | null> {
  "use cache: private";

  const viewer = await readEntitlementViewer();

  if (!viewer) {
    return null;
  }

  cacheTag(getUserSubscriptionCacheTag(viewer.userId));

  const { ownTier, sponsorId, tier, userId } = viewer;

  const [now, ownTotals, totals] = await Promise.all([
    getRequestInstant(),
    readUsageTotals(userId),
    readUsageTotals(userId, sponsorId),
  ]);

  const allowance = toAllowance({ now, own: { tier: ownTier, totals: ownTotals }, tier, totals });
  return viewer.organizationId ? toShownAllowance(allowance) : allowance;
}
