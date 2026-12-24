import "server-only";
import { prisma } from "@zoonk/db";
import { readPlanReadiness } from "../../plans/_utils/plan-readiness";
import { getPathOnboarding } from "../../view-models/onboarding/get-onboarding";
import { type LibraryLessonCompletion } from "../contract";

const NOTHING_LEFT = { planQuestions: 0, testMinutes: null };

/** The questions lesson 1 came before, which its end offers once more. */
async function readPutOffQuestions(goalId: string) {
  const result = await getPathOnboarding({ goalId });

  if (result.status !== "ready") {
    return NOTHING_LEFT;
  }

  const { planQuestions, testMinutes } = result.onboarding.guide;
  return { planQuestions, testMinutes };
}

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
  const goals = await prisma.orm.public.Goal.where({
    openingLessonId: lessonId,
    planRevealedAt: null,
    status: "active",
    userId,
  })
    .orderBy((row) => row.createdAt.desc())
    .select("displayName", "id", "questionsLaterAt")
    .all();

  const goal = goals.find(({ id }) => id === goalId) ?? goals[0];

  if (!goal) {
    return null;
  }

  const questionsLater = goal.questionsLaterAt !== null;

  const [readiness, questions] = await Promise.all([
    readPlanReadiness({ goalId: goal.id, userId }),
    questionsLater ? readPutOffQuestions(goal.id) : NOTHING_LEFT,
  ]);

  return {
    ...questions,
    goalId: goal.id,
    goalTitle: goal.displayName,
    planReady: readiness?.ready ?? false,
    questionsLater,
  };
}
