import { found } from "@zoonk/db";
import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getBuddyConversationsCacheTag, getGoalsCacheTag } from "../cache/tags";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { lockLessonQuestionThread } from "./_utils/thread-lock";
import { blockingQuestionWhere } from "./answer-status";

type DeleteOutcome = { status: "conflict" | "deleted" | "notFound" };

export async function deleteBuddyConversation({
  conversationId,
  goalId,
}: {
  conversationId: string;
  goalId: string;
}): Promise<DeleteOutcome | { status: "unauthorized" }> {
  const access = await findOwnedGoal(goalId);

  if (access.status !== "ready") {
    return access;
  }

  if (!isUuid(conversationId)) {
    return { status: "notFound" };
  }

  const { userId } = access;

  const result = await writeLearnerChange<DeleteOutcome>({ userId }, async (transaction) => {
    const thread = await transaction.orm.public.LessonQuestionThread.where({
      goalId,
      id: conversationId,
      kind: "plan",
      userId,
    })
      .select("id")
      .first();

    if (!thread) {
      const removed = await transaction.orm.public.TutorQuestionActivity.where({
        conversationId,
        goalId,
        userId,
      })
        .select("questionId")
        .first();

      return unchanged({ status: removed ? "deleted" : "notFound" });
    }

    await lockLessonQuestionThread({ threadId: thread.id, transaction });

    const answering = await transaction.orm.public.LessonQuestion.where(
      blockingQuestionWhere({ now: new Date() }),
    )
      .where({ threadId: thread.id })
      .select("id")
      .first();

    if (answering) {
      return unchanged({ status: "conflict" });
    }

    await found(transaction.orm.public.LessonQuestionThread.where({ id: thread.id }).deleteAll());
    return { status: "deleted" };
  });

  if (result.status === "deleted") {
    revalidateCacheTags([
      getBuddyConversationsCacheTag(userId, access.goal.id),
      getGoalsCacheTag(userId),
    ]);
  }

  return result;
}
