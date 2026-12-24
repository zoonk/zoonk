import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { claimUsageInTransaction } from "./_utils/claim-usage-in-transaction";
import { type EntitlementViewer, forSubject } from "./_utils/entitlement-viewer";
import { claimGuestSpend, findGuestHome } from "./_utils/guest-spend-budget";
import { countUsage } from "./_utils/usage-counts";
import { getDailySpendBudgetMicros, getEstimatedCostMicros, getUsageRule } from "./limits";

/** Under the learner's usage lock. Count one generated lesson, including on replays, and reserve today's spend without a second start. */
export async function reserveLessonDrawings({
  lessonId,
  preparing,
  targetId,
  tx,
  viewer: asked,
}: {
  lessonId: string;
  preparing: boolean;
  targetId: string;
  tx: TransactionClient;
  viewer: EntitlementViewer;
}) {
  const viewer = await forSubject(tx, asked, { lessonId });
  const { payerId, tier, userId } = viewer;
  const kind = "lessonStart";
  const now = new Date();
  const costMicros = getEstimatedCostMicros({ generated: true, kind });
  const where = { userUsageTarget: { kind: "lessonStart" as const, targetId: lessonId, userId } };
  const start = await tx.usageRecord.findUnique({ where });

  if (!start && preparing) {
    const { decision } = await claimUsageInTransaction({
      generated: true,
      kind,
      now,
      preparing,
      targetId: lessonId,
      transaction: tx,
      viewer,
    });

    return decision.status === "allowed";
  }

  if (!start || start.releasedAt || (!preparing && !start.countedAt)) {
    return false;
  }

  const counts = await countUsage({ client: tx, kind, now, sponsorId: payerId, userId });
  const { generatedTotal } = getUsageRule({ kind, tier });

  if (
    counts.spentTodayMicros + costMicros > getDailySpendBudgetMicros(tier) ||
    (!start.generated && generatedTotal !== undefined && counts.generatedTotal >= generatedTotal)
  ) {
    return false;
  }

  if (
    viewer.isGuest &&
    !(await claimGuestSpend({
      costMicros,
      now,
      organizationId: viewer.organizationId ?? (await findGuestHome(tx, userId)),
      transaction: tx,
    }))
  ) {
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
      sponsorOrganizationId: payerId,
      targetId,
      userId,
    },
  });

  return true;
}
