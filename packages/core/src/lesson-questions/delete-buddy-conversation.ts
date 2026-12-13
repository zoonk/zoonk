import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getBuddyConversationsCacheTag, getGoalsCacheTag } from "../cache/tags";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { lockLessonQuestionThread } from "./_utils/thread-lock";
import { abandonedAnswerWhere, abandonedPlanRequestWhere } from "./answer-status";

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
    const thread = await transaction.lessonQuestionThread.findFirst({
      select: { id: true },
      where: { goalId, id: conversationId, kind: "plan", userId },
    });

    if (!thread) {
      const removed = await transaction.tutorQuestionActivity.findFirst({
        select: { questionId: true },
        where: { conversationId, goalId, userId },
      });

      return unchanged({ status: removed ? "deleted" : "notFound" });
    }

    await lockLessonQuestionThread({ threadId: thread.id, transaction });

    const now = new Date();

    const answering = await transaction.lessonQuestion.findFirst({
      select: { id: true },
      where: {
        NOT: [abandonedAnswerWhere(now), abandonedPlanRequestWhere(now)],
        status: { in: ["pending", "running"] },
        threadId: thread.id,
      },
    });

    if (answering) {
      return unchanged({ status: "conflict" });
    }

    await transaction.lessonQuestionThread.delete({ where: { id: thread.id } });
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
