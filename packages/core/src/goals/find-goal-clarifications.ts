import "server-only";
import { prisma } from "@zoonk/db";
import { type GoalClarification, readClarifications } from "./goal-clarifications";

/**
 * A goal's answers live once, on the onboarding card it started from. A goal with no card (one
 * continued at the next level, or made outside onboarding) has none.
 */
export async function findGoalClarifications(goal: {
  onboardingDraftId: string | null;
}): Promise<GoalClarification[]> {
  if (!goal.onboardingDraftId) {
    return [];
  }

  const draft = await prisma.onboardingDraft.findUnique({
    select: { clarifications: true },
    where: { id: goal.onboardingDraftId },
  });

  return readClarifications(draft?.clarifications);
}
