import "server-only";
import { matching, tables } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { claimUsageInTransaction } from "../entitlements/_utils/claim-usage-in-transaction";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { lockUsageForViewer } from "../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";

// Reserve the higher measured cost of a full course or language bank.
export const BANK_COST_MICROS = 600_000;

/**
 * Only the winning workflow spends. Move the start's reservation to that run once.
 * A later run, including one writing ahead, needs room in today's budget of its own.
 */
export async function payForBank({
  reservationId,
  userId,
  workflowRunId,
}: {
  reservationId?: string;
  userId: string;
  workflowRunId: string;
}) {
  const paid = await writeLearnerChange<boolean>({ userId }, async (transaction) => {
    const viewer = await getEntitlementViewerFor(userId, transaction);

    if (!viewer || viewer.isGuest) {
      return unchanged(false);
    }

    await lockUsageForViewer({ transaction, userId });
    const now = new Date();

    if (reservationId) {
      await transaction
        .update(tables.usageRecords)
        .set({ costMicros: 0, countedAt: now })
        .where(
          matching.usageRecords({
            countedAt: { isNull: true },
            id: reservationId,
            kind: "assist",
            userId,
          }),
        );
    }

    const { decision, recorded } = await claimUsageInTransaction({
      costMicros: BANK_COST_MICROS,
      generated: false,
      kind: "assist",
      now,
      spendOnly: true,
      targetId: getHashedUuid(`skill-test-run:${workflowRunId}`),
      transaction,
      viewer,
    });

    return recorded ? true : unchanged(decision.status === "allowed");
  });

  if (paid) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return paid;
}
