import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type EntitlementViewer } from "./_utils/entitlement-viewer";
import { claimGuestSpend } from "./_utils/guest-spend-budget";
import { countUsage } from "./_utils/usage-counts";
import { getDailySpendBudgetMicros, getEstimatedCostMicros, getUsageRule } from "./limits";

/** Under the start's usage lock. Count one generated lesson, including on replays, and reserve today's spend without a second start. */
export async function reserveLessonDrawings({
  lessonId,
  targetId,
  tx,
  viewer,
}: {
  lessonId: string;
  targetId: string;
  tx: TransactionClient;
  viewer: EntitlementViewer;
}) {
  const { tier, userId } = viewer;
  const kind = "lessonStart";
  const now = new Date();
  const costMicros = getEstimatedCostMicros({ generated: true, kind });
  const where = { userUsageTarget: { kind: "lessonStart" as const, targetId: lessonId, userId } };
  const start = await tx.usageRecord.findUnique({ where });

  if (!start?.countedAt) {
    return false;
  }

  const counts = await countUsage({ client: tx, kind, now, userId });
  const { generatedTotal } = getUsageRule({ kind, tier });

  if (
    counts.spentTodayMicros + costMicros > getDailySpendBudgetMicros(tier) ||
    (!start.generated && generatedTotal !== undefined && counts.generatedTotal >= generatedTotal)
  ) {
    return false;
  }

  if (viewer.isGuest && !(await claimGuestSpend({ costMicros, now, transaction: tx }))) {
    return false;
  }

  if (!start.generated) {
    await tx.usageRecord.update({ data: { generated: true }, where });
  }

  await tx.usageRecord.create({
    data: {
      costMicros,
      guestSpendMicros: viewer.isGuest ? costMicros : 0,
      kind,
      releasedAt: now,
      targetId,
      userId,
    },
  });

  return true;
}
