import "server-only";
import { gateMemoryFact } from "@zoonk/ai/tasks/memory/memory-gate";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getMemoryCacheTag } from "../cache/tags";
import { oweAudienceBackgroundReview } from "../goals/_utils/owe-audience-judgments";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";

/**
 * Internal, for the follow-up a learner's correction owes. A newer correction wins: the flag only
 * lands on the wording it was checked for. A model failure throws, so the step retries.
 */
export async function checkFactSensitivity({
  factId,
  statement,
}: {
  factId: string;
  statement: string;
}): Promise<void> {
  const fact = await db.query.memoryFacts.findFirst({ where: { id: factId, statement } });

  if (!fact) {
    return;
  }

  const verdict = await gateMemoryFact({
    analytics: { contentScope: "personal", distinctId: fact.userId },
    candidate: { category: fact.category, evidence: statement, statement },
  });

  if (verdict.sensitive === fact.sensitive) {
    return;
  }

  const changed = await writeLearnerChange({ userId: fact.userId }, async (tx) => {
    const current = await tx.query.memoryFacts.findFirst({
      where: { id: factId, statement, userId: fact.userId },
    });

    if (!current || current.sensitive === verdict.sensitive) {
      return unchanged(false);
    }

    foundRow(
      await tx
        .update(tables.memoryFacts)
        .set({ sensitive: verdict.sensitive })
        .where(eq(tables.memoryFacts.id, factId))
        .returning({ id: tables.memoryFacts.id }),
    );

    if (current.status === "active" && current.category === "background") {
      await oweAudienceBackgroundReview({ tx, userId: fact.userId });
    }

    return true;
  });

  if (changed) {
    revalidateCacheTags([getMemoryCacheTag(fact.userId)]);
  }
}
