import "server-only";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readUsageTotals } from "../learner/facts/usage-totals";
import { readEntitlementViewer } from "./_utils/entitlement-viewer";
import { evaluateUsage } from "./_utils/evaluate-usage";
import { getUsageCounts } from "./_utils/usage-counts";
import { type AllowanceLimit } from "./contract";

/** Display read; returns null with room or without a session. Creating a goal checks again. */
export async function findGoalStartLimit(): Promise<AllowanceLimit | null> {
  const viewer = await readEntitlementViewer();

  if (!viewer) {
    return null;
  }

  const [now, totals] = await Promise.all([
    getRequestInstant(),
    readUsageTotals(viewer.userId, viewer.sponsorId ?? null),
  ]);

  const decision = evaluateUsage({
    costMicros: 0,
    counts: getUsageCounts(totals, "goal"),
    generated: false,
    kind: "goal",
    now,
    tier: viewer.tier,
  });

  return decision.status === "limitReached" ? decision.limit : null;
}
