import "server-only";
import { isLiveCallAvailable } from "@zoonk/ai/tasks/language/live-call-session";
import { readEntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { evaluateUsage, getCallTimeLeft } from "../../../entitlements/_utils/evaluate-usage";
import { getRollingLimitOpening } from "../../../entitlements/_utils/rolling-usage";
import { getUsageCounts } from "../../../entitlements/_utils/usage-counts";
import { getUsageResets } from "../../../entitlements/_utils/usage-periods";
import { getEstimatedCostMicros, getUsageRule } from "../../../entitlements/limits";
import { getRequestInstant } from "../../../learner/facts/request-instant";
import { readUsageTotals } from "../../../learner/facts/usage-totals";
import { type CallTime } from "../call-page-contract";
import { toPracticeCallLengths } from "./call-lengths";

export async function readCallAvailability() {
  "use cache: private";
  const viewer = await readEntitlementViewer();

  if (!viewer || viewer.tier === "guest") {
    return {
      call: { ...toPracticeCallLengths({ left: null, tier: "guest" }), paused: false },
      time: null,
    };
  }

  const { tier } = viewer;
  const [now, totals] = await Promise.all([getRequestInstant(), readUsageTotals(viewer.userId)]);
  const kind = "conversation";
  const counts = getUsageCounts(totals, kind);

  const remaining = getCallTimeLeft({
    kind,
    tier,
    usedLast30Days: counts.secondsLast30Days,
    usedToday: counts.secondsToday,
  });

  const decision = evaluateUsage({
    costMicros: getEstimatedCostMicros({ generated: false, kind }),
    counts,
    generated: false,
    kind,
    now,
    tier,
  });

  const limit = decision.status === "limitReached" ? decision.limit : null;

  const rule = getUsageRule({ kind, tier });

  const left =
    limit && limit.period !== "total"
      ? {
          limit: (limit.period === "day" ? rule.daySeconds : rule.rolling30Days) ?? 0,
          period: limit.period,
          seconds: 0,
        }
      : remaining;

  const rolling =
    left?.period === "rolling30Days" && !limit
      ? getRollingLimitOpening({
          counts,
          kind,
          limit: left.limit,
          now,
          required: left.seconds + 1,
          resource: "callSeconds",
          tier,
        })
      : null;

  const reset = left?.period === "day" ? getUsageResets(now).day : (limit?.availableAt ?? rolling);
  const time: CallTime | null = left ? { ...left, resetsAt: reset?.toISOString() ?? null } : null;

  return {
    call: {
      ...toPracticeCallLengths({ availableAt: limit?.availableAt, left, tier }),
      paused: !isLiveCallAvailable(),
    },
    time,
  };
}
