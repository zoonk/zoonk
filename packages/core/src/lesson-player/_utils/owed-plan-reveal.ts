import "server-only";
import { prisma } from "@zoonk/db";
import { readPlanReadiness } from "../../plans/_utils/plan-readiness";
import { type LibraryLessonCompletion } from "../contract";

/**
 * Internal: `userId` comes from the session. A learner who started with this lesson sees their plan
 * next: the plan of the goal they opened it from, when several start with it.
 */
export async function findOwedPlanReveal({
  goalId,
  lessonId,
  userId,
}: {
  /** The goal the run counted for. */
  goalId: string | null;
  lessonId: string;
  userId: string;
}): Promise<LibraryLessonCompletion["planReveal"]> {
  const goals = await prisma.goal.findMany({
    orderBy: { createdAt: "desc" },
    select: { displayName: true, id: true },
    where: { openingLessonId: lessonId, planRevealedAt: null, status: "active", userId },
  });

  const goal = goals.find(({ id }) => id === goalId) ?? goals[0];

  if (!goal) {
    return null;
  }

  const readiness = await readPlanReadiness({ goalId: goal.id, userId });

  return { goalId: goal.id, goalTitle: goal.displayName, planReady: readiness?.ready ?? false };
}
