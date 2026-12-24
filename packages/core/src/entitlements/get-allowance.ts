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
 * are left, never how much someone uses elsewhere. Without a goal, it's for the one they're on.
 */
export async function getAllowance(goalId?: string): Promise<Allowance | null> {
  "use cache: private";

  const viewer = await readEntitlementViewer({ goalId });

  if (!viewer) {
    return null;
  }

  cacheTag(getUserSubscriptionCacheTag(viewer.userId));

  const [now, totals] = await Promise.all([
    getRequestInstant(),
    readUsageTotals(viewer.userId, viewer.sponsorId),
  ]);

  const allowance = toAllowance({ now, tier: viewer.tier, totals });
  return viewer.organizationId ? toShownAllowance(allowance) : allowance;
}
