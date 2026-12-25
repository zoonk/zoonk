import "server-only";
import { matching, tables } from "@zoonk/db";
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
    const failed = await tx
      .update(tables.lessonQuestions)
      .set({ status: "failed" })
      .where(
        matching.lessonQuestions({
          generationRevision: revision,
          id: questionId,
          status: "running",
          ...questionsOf(learner),
        }),
      );

    if (!failed.rowCount) {
      return unchanged(0);
    }

    if (givesBack) {
      await tx
        .update(tables.usageRecords)
        .set({ releasedAt: new Date(), targetId: crypto.randomUUID() })
        .where(
          matching.usageRecords({
            kind: "tutorMessage",
            targetId: questionId,
            userId,
            // A pre-deploy claim can only be identified safely on its first attempt.
            ...(revision === 1
              ? { OR: [{ tutorRevision: 1 }, { tutorRevision: { isNull: true } }] }
              : { tutorRevision: revision }),
          }),
        );
    }

    return failed.rowCount;
  });

  if (givesBack && updated > 0) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return updated;
}
