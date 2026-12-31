import "server-only";
import { cacheTag } from "next/cache";
import { getUserSubscriptionCacheTag } from "../cache/tags";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readUnfinishedLesson } from "../learner/facts/unfinished-lesson";
import { readUsageTotals } from "../learner/facts/usage-totals";
import { toAllowance, toShownAllowance } from "./_utils/allowance-view";
import { readEntitlementViewer } from "./_utils/entitlement-viewer";
import { type Allowance, getReachedCap } from "./contract";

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

  const { sponsorId, tier, userId } = viewer;

  const [now, totals] = await Promise.all([
    getRequestInstant(),
    readUsageTotals(userId, sponsorId ?? null),
  ]);

  const allowance = toAllowance({
    now,
    // The site isn't told that someone bought Plus on Zoonk.
    ...(sponsorId && { unpaid: { tier: "free", totals } }),
    tier,
    totals,
  });

  if (viewer.organizationId) {
    return { ...toShownAllowance(allowance), unfinishedLesson: null };
  }

  const cap = getReachedCap({ allowance, kind: "lessonStart" });
  return { ...allowance, unfinishedLesson: cap && (await readUnfinishedLesson(userId)) };
}
