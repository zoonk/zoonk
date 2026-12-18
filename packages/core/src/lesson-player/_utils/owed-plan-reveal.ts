import "server-only";
import { prisma } from "@zoonk/db";
import { readPlanReadiness } from "../../plans/_utils/plan-readiness";
import { type LibraryLessonCompletion } from "../contract";

/** Internal: `userId` comes from the session. */
export async function findOwedPlanReveal({
  goalId,
  lessonId,
  userId,
}: {
  goalId: string | null;
  lessonId: string;
  userId: string;
}): Promise<LibraryLessonCompletion["planReveal"]> {
  const goals = await prisma.goal.findMany({
    orderBy: { createdAt: "desc" },
    select: { displayName: true, id: true, questionsLaterAt: true },
    where: { openingLessonId: lessonId, planRevealedAt: null, status: "active", userId },
  });

  const goal = goals.find(({ id }) => id === goalId) ?? goals[0];

  if (!goal) {
    return null;
  }

  const readiness = await readPlanReadiness({ goalId: goal.id, userId });

  return {
    goalId: goal.id,
    goalTitle: goal.displayName,
    planReady: readiness?.ready ?? false,
    questionsLater: goal.questionsLaterAt !== null,
  };
}
