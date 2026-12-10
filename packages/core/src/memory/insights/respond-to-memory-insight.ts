import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getMemoryCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getSession } from "../../users/get-session";
import { type MemoryInsightAnswerInput, type MemoryInsightView } from "../memory-contract";
import { toMemoryInsightView } from "./_utils/insight-view";

export type MemoryInsightAnswerResult =
  | { insight: MemoryInsightView; status: "updated" }
  | { status: "alreadyAnswered" | "notFound" | "unauthorized" };

export async function respondToMemoryInsight({
  input,
  insightId,
}: {
  input: MemoryInsightAnswerInput;
  insightId: string;
}): Promise<MemoryInsightAnswerResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isUuid(insightId)) {
    return { status: "notFound" };
  }

  const userId = session.user.id;

  const insight = await prisma.memoryInsight.findFirst({
    where: { id: insightId, kind: "tip", message: { not: null }, userId },
  });

  if (!insight) {
    return { status: "notFound" };
  }

  if (insight.status !== "pending") {
    return { status: "alreadyAnswered" };
  }

  const updated = await writeLearnerChange({ userId }, async (tx) => {
    const [saved] = await tx.memoryInsight.updateManyAndReturn({
      data: { respondedAt: new Date(), status: input.status },
      where: { id: insightId, status: "pending", userId },
    });

    if (!saved) {
      return unchanged(null);
    }

    return saved;
  });

  if (!updated) {
    return { status: "alreadyAnswered" };
  }

  revalidateCacheTags([getMemoryCacheTag(userId)]);

  const view = toMemoryInsightView(updated);

  return view ? { insight: view, status: "updated" } : { status: "notFound" };
}
