import "server-only";
import { isLiveCallAvailable } from "@zoonk/ai/tasks/language/live-call-session";
import { readEntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { evaluateUsage, getCallTimeLeft } from "../../../entitlements/_utils/evaluate-usage";
import { getUsageCounts } from "../../../entitlements/_utils/usage-counts";
import { getEstimatedCostMicros } from "../../../entitlements/limits";
import { getRequestInstant } from "../../../learner/facts/request-instant";
import { readUsageTotals } from "../../../learner/facts/usage-totals";
import { toPracticeCallLengths } from "./call-lengths";

/** Whether a call can start and how long it can be; never how much call time is left. */
export async function readCallAvailability() {
  "use cache: private";
  const viewer = await readEntitlementViewer();

  if (!viewer || viewer.tier === "guest") {
    return { call: { ...toPracticeCallLengths({ left: null, tier: "guest" }), paused: false } };
  }

  const { tier } = viewer;
  const [now, totals] = await Promise.all([getRequestInstant(), readUsageTotals(viewer.userId)]);
  const kind = "conversation";
  const counts = getUsageCounts(totals, kind);

  const decision = evaluateUsage({
    costMicros: getEstimatedCostMicros({ generated: false, kind }),
    counts,
    generated: false,
    kind,
    now,
    tier,
  });

  const limit = decision.status === "limitReached" ? decision.limit : null;

  const left =
    limit && limit.period !== "total"
      ? { period: limit.period, seconds: 0 }
      : getCallTimeLeft({
          kind,
          tier,
          usedLast30Days: counts.secondsLast30Days,
          usedToday: counts.secondsToday,
        });

  return {
    call: {
      ...toPracticeCallLengths({ availableAt: limit?.availableAt, left, tier }),
      paused: !isLiveCallAvailable(),
    },
  };
}
