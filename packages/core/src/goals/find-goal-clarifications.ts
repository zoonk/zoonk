import "server-only";
import { db } from "@zoonk/db";
import { type GoalClarification, readClarifications } from "./goal-clarifications";

/**
 * A goal's answers live once, on the onboarding card it started from, which a goal continuing it
 * keeps. A goal made outside onboarding has none.
 */
export async function findGoalClarifications(goal: {
  onboardingDraftId: string | null;
}): Promise<GoalClarification[]> {
  if (!goal.onboardingDraftId) {
    return [];
  }

  const draft = await db.query.onboardingDrafts.findFirst({
    columns: { clarifications: true },
    where: { id: goal.onboardingDraftId },
  });

  return readClarifications(draft?.clarifications);
}
