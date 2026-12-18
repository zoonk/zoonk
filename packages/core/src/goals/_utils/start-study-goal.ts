import { type TransactionClient } from "@zoonk/db";
import { enrollOnboardingMissions } from "../../onboarding-missions/settle-onboarding-missions";

/** In the write that creates a study goal: the learner's start preference, then their missions. */
export async function startStudyGoal(
  tx: TransactionClient,
  { goalId, questionsLater, userId }: { goalId: string; questionsLater?: boolean; userId: string },
) {
  if (questionsLater) {
    await tx.goal.update({ data: { questionsLaterAt: new Date() }, where: { id: goalId } });
  }

  await enrollOnboardingMissions(tx, { goalIds: [goalId], userId });
}
