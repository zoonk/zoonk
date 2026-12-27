import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getMemoryCacheTag } from "../cache/tags";
import { hasNonSensitiveBackground } from "../goals/_utils/goal-audience-evidence";
import { oweAudienceBackgroundReview } from "../goals/_utils/owe-audience-judgments";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";
import { forgetExampleLines } from "./_utils/forget-example-lines";
import { findHistoryIds } from "./_utils/memory-writes";

export type MemoryFactEraseResult =
  | { erased: number; status: "erased" }
  | StaffWriteHold
  | { status: "forbidden" | "notFound" | "unauthorized" };

/**
 * Admins only. Unlike the learner's delete, it can't be undone: the fact, the facts it replaced and
 * their example lines go now.
 */
export async function eraseMemoryFactForSupport({
  approval,
  factId,
}: {
  approval?: PasskeyAssertion;
  factId: string;
}): Promise<MemoryFactEraseResult> {
  const gate = await approveStaffWrite({ approval, write: { factId, kind: "eraseMemoryFact" } });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!isUuid(factId)) {
    return { status: "notFound" };
  }

  const fact = await db.query.memoryFacts.findFirst({
    columns: { userId: true },
    where: { id: factId },
  });

  if (!fact) {
    return { status: "notFound" };
  }

  const result = await writeLearnerChange({ userId: fact.userId }, async (transaction) => {
    const current = await transaction.query.memoryFacts.findFirst({ where: { id: factId } });

    if (!current) {
      return unchanged(null);
    }

    const historyIds = await findHistoryIds({
      factId,
      status: current.status === "deleted" ? "deleted" : "superseded",
      transaction,
    });

    const [{ rowCount }] = await Promise.all([
      transaction
        .delete(tables.memoryFacts)
        .where(matching.memoryFacts({ id: { in: [factId, ...historyIds] }, userId: fact.userId })),
      forgetExampleLines({ client: transaction, userId: fact.userId }),
    ]);

    if (current.status === "active" && hasNonSensitiveBackground([current])) {
      await oweAudienceBackgroundReview({ tx: transaction, userId: fact.userId });
    }

    return rowCount ? { erased: rowCount, userId: fact.userId } : unchanged(null);
  });

  if (!result) {
    return { status: "notFound" };
  }

  revalidateCacheTags([getMemoryCacheTag(result.userId)]);

  return { erased: result.erased, status: "erased" };
}
