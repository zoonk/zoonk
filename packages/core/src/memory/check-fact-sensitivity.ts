import "server-only";
import { gateMemoryFact } from "@zoonk/ai/tasks/memory/memory-gate";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getMemoryCacheTag } from "../cache/tags";
import { oweAudienceBackgroundReview } from "../goals/_utils/release-goal-audience-waits";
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
  const fact = await prisma.memoryFact.findFirst({ where: { id: factId, statement } });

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
    const current = await tx.memoryFact.findUnique({
      where: { id: factId, statement, userId: fact.userId },
    });

    if (!current || current.sensitive === verdict.sensitive) {
      return unchanged(false);
    }

    await tx.memoryFact.update({ data: { sensitive: verdict.sensitive }, where: { id: factId } });

    if (current.status === "active" && current.category === "background") {
      await oweAudienceBackgroundReview({ tx, userId: fact.userId });
    }

    return true;
  });

  if (changed) {
    revalidateCacheTags([getMemoryCacheTag(fact.userId)]);
  }
}
