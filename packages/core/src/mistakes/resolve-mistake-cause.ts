import "server-only";
import {
  type MistakeCauseInput,
  classifyMistakeCause,
} from "@zoonk/ai/tasks/mistakes/mistake-cause";
import { type MistakeCause, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";

/**
 * Internal, for the follow-up that answer recording owes. A cause saved meanwhile is never
 * overwritten; a model failure throws, so the step retries.
 */
export async function resolveMistakeCause({
  cause: input,
  mistakeId,
  userId,
}: {
  cause: MistakeCauseInput;
  mistakeId: string;
  userId: string;
}): Promise<MistakeCause | null> {
  const { data } = await classifyMistakeCause({
    ...input,
    analytics: { contentScope: "personal", distinctId: userId },
  });

  const saved = await writeLearnerChange({ userId }, async (tx) => {
    const [mistake] = await tx
      .update(tables.mistakes)
      .set({ cause: data.cause })
      .where(matching.mistakes({ cause: { isNull: true }, id: mistakeId, userId }))
      .returning({ attemptId: tables.mistakes.attemptId });

    if (!mistake) {
      return unchanged(null);
    }

    if (mistake.attemptId) {
      await tx
        .update(tables.attempts)
        .set({ cause: data.cause })
        .where(matching.attempts({ cause: { isNull: true }, id: mistake.attemptId, userId }));
    }

    return data.cause;
  });

  if (saved) {
    revalidateCacheTags([getLearnerModelCacheTag(userId)]);
  }

  return saved;
}
