import { or } from "@zoonk/db";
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
    const count = await tx.orm.public.LessonQuestion.where({
      generationRevision: revision,
      id: questionId,
      status: "running",
    })
      .where(questionsOf(learner))
      .updateAndCount({ status: "failed" });

    if (count === 0) {
      return unchanged({ count });
    }

    if (givesBack) {
      await tx.orm.public.UsageRecord.where({ kind: "tutorMessage", targetId: questionId, userId })
        .where((usage) =>
          // A pre-deploy claim can only be identified safely on its first attempt.
          revision === 1
            ? or(usage.tutorRevision.eq(1), usage.tutorRevision.isNull())
            : usage.tutorRevision.eq(revision),
        )
        .updateAndCount({ releasedAt: new Date(), targetId: crypto.randomUUID() });
    }

    return { count };
  });

  if (givesBack && updated.count > 0) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return updated;
}
