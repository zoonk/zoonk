import { type GoalKind, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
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
    foundRow(
      await tx
        .update(tables.goals)
        .set({ questionsLaterAt: new Date() })
        .where(eq(tables.goals.id, goalId))
        .returning({ id: tables.goals.id }),
    );
  }

  await enrollOnboardingMissions(tx, { goalIds: [goalId], userId });
}
