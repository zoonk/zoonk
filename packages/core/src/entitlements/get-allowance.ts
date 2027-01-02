import "server-only";
import { cacheTag } from "next/cache";
import { getUserSubscriptionCacheTag } from "../cache/tags";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readUnfinishedLesson } from "../learner/facts/unfinished-lesson";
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

  const viewer = await readEntitlementViewer(goalId);

  if (!viewer) {
    return null;
  }

  cacheTag(getUserSubscriptionCacheTag(viewer.userId));

  const { organizationId, payerId, sponsorId, tier, userId } = viewer;
  const isOnTheirPage = sponsorId !== undefined && sponsorId !== payerId;

  const [now, totals, unfinishedLesson] = await Promise.all([
    getRequestInstant(),
    readUsageTotals(userId, sponsorId ?? null),
    organizationId ? null : readUnfinishedLesson(userId),
  ]);

  const allowance = toAllowance({
    now,
    // The site isn't told that someone bought Plus on Zoonk.
    ...(isOnTheirPage && { unpaid: { tier: "free", totals } }),
    tier,
    totals,
  });

  return { ...(organizationId ? toShownAllowance(allowance) : allowance), unfinishedLesson };
}
