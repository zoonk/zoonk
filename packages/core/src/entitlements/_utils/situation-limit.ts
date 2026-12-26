import { type TransactionClient } from "@zoonk/db";
import { LIVE_CALL_ATTEMPTS_PER_DAY } from "../../live-calls/live-call-limits";
import { type AllowanceLimit } from "../contract";
import { USAGE_WINDOW_MS, getCallMonthlyBudgetMicros, getEstimatedCostMicros } from "../limits";
import { type EntitlementViewer } from "./entitlement-viewer";
import { getUsagePeriodStarts, getUsageResets } from "./usage-periods";

/** Under the usage lock. Bound writing separately so an unused draft never costs talk time. */
export async function findSituationLimit({
  now,
  transaction,
  viewer,
}: {
  now: Date;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<AllowanceLimit | null> {
  const { tier, userId } = viewer;
  const starts = getUsagePeriodStarts(now);
  const cost = getEstimatedCostMicros({ generated: true, kind: "conversation" });
  const monthly = Math.floor(getCallMonthlyBudgetMicros(tier) / cost);

  const drafts = await transaction.query.usageRecords.findMany({
    columns: { createdAt: true },
    limit: Math.max(monthly, LIVE_CALL_ATTEMPTS_PER_DAY),
    orderBy: { createdAt: "desc" },
    where: {
      createdAt: { gt: starts.rolling30Days },
      generated: true,
      kind: "conversation",
      userId,
    },
  });

  const boundary = drafts[monthly - 1];
  const opening = boundary && new Date(boundary.createdAt.getTime() + USAGE_WINDOW_MS);
  const daily = drafts[LIVE_CALL_ATTEMPTS_PER_DAY - 1];

  if (daily && daily.createdAt >= starts.day && (!opening || getUsageResets(now).day > opening)) {
    return { limit: LIVE_CALL_ATTEMPTS_PER_DAY * cost, period: "day", resource: "aiSpend", tier };
  }

  return opening
    ? {
        availableAt: opening,
        limit: monthly * cost,
        period: "rolling30Days",
        resource: "aiSpend",
        tier,
      }
    : null;
}
