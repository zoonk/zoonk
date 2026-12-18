import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../../cache/tags";
import { findActiveGoalId } from "../../goals/_utils/goal-view";

const LESSON_PLAN_SELECT = {
  goal: { select: { details: true, id: true } },
  id: true,
  settings: true,
} as const;

/** A private read that calls `findLearnerLessonPlan` carries these, which plan and goal writes and a switch of active goal expire. */
export function getLearnerLessonPlanCacheTags(userId: string): string[] {
  return [getGoalsCacheTag(userId), getLearningProfileCacheTag(userId)];
}

export async function findLearnerLessonPlan({
  client = prisma,
  lessonId,
  userId,
}: {
  client?: TransactionClient;
  lessonId: string;
  userId: string;
}) {
  const withLesson = await client.plan.findFirst({
    orderBy: { updatedAt: "desc" },
    select: LESSON_PLAN_SELECT,
    where: { goal: { userId }, items: { some: { lessonId } } },
  });

  if (withLesson) {
    return withLesson;
  }

  const activeGoalId = await findActiveGoalId(userId, undefined, client);

  return activeGoalId
    ? client.plan.findFirst({
        select: LESSON_PLAN_SELECT,
        where: { goal: { userId }, goalId: activeGoalId },
      })
    : null;
}
