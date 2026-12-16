import { readGoalPreparation } from "@zoonk/core/goals/goal-preparation";
import { copyLinkedPlan } from "@zoonk/core/plans/copy-linked-plan";

export async function readGoalPreparationStep(goalId: string) {
  "use step";

  return readGoalPreparation(goalId);
}

export async function copyLinkedPlanStep(goalId: string): Promise<void> {
  "use step";

  await copyLinkedPlan(goalId);
}
