import "server-only";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";

/** `givesBack` returns the tutor message the question was charged, in the same write. */
export async function markClaimedLessonQuestionAnswerFailed({
  givesBack = false,
  questionId,
  revision,
  userId,
}: {
  givesBack?: boolean;
  questionId: string;
  revision: number;
  userId: string;
}) {
  const updated = await writeLearnerChange({ userId }, async (tx) => {
    const failed = await tx.lessonQuestion.updateMany({
      data: { status: "failed" },
      where: {
        generationRevision: revision,
        id: questionId,
        status: "running",
        thread: { userId },
      },
    });

    if (failed.count === 0) {
      return unchanged(failed);
    }

    if (givesBack) {
      await tx.usageRecord.updateMany({
        data: { releasedAt: new Date(), targetId: crypto.randomUUID() },
        where: {
          kind: "tutorMessage",
          targetId: questionId,
          userId,
          // A pre-deploy claim can only be identified safely on its first attempt.
          ...(revision === 1
            ? { OR: [{ tutorRevision: 1 }, { tutorRevision: null }] }
            : { tutorRevision: revision }),
        },
      });
    }

    return failed;
  });

  if (givesBack && updated.count > 0) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return updated;
}
