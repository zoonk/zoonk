import "server-only";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { questionsOf } from "./questions-of";

/** `givesBack` returns the tutor message the question was charged, in the same write. */
export async function markClaimedLessonQuestionAnswerFailed({
  givesBack = false,
  learner,
  questionId,
  revision,
}: {
  givesBack?: boolean;
  learner: LearnerScope;
  questionId: string;
  revision: number;
}) {
  const { userId } = learner;

  const updated = await writeLearnerChange({ userId }, async (tx) => {
    const failed = await tx.lessonQuestion.updateMany({
      data: { status: "failed" },
      where: {
        generationRevision: revision,
        id: questionId,
        status: "running",
        ...questionsOf(learner),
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
