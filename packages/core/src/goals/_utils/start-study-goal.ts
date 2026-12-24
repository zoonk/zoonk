import { type GoalKind, type TransactionClient, found } from "@zoonk/db";
import { enrollOnboardingMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { type GoalCreateInput } from "../goal-contract";

/** In the write that creates a study goal: the learner's start preference, then their missions. */
export async function startStudyGoal(
  tx: TransactionClient,
  {
    goalId,
    input,
    kind,
    userId,
  }: { goalId: string; input: Partial<GoalCreateInput>; kind: GoalKind; userId: string },
) {
  if (kind === "explain") {
    return;
  }

  if (input.questionsLater) {
    await found(
      tx.orm.public.Goal.where({ id: goalId }).updateAll({ questionsLaterAt: new Date() }),
    );
  }

  await enrollOnboardingMissions(tx, { goalIds: [goalId], userId });
}
