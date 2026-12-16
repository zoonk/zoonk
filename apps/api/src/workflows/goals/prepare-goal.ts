import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { type GoalKind } from "@zoonk/db";
import { startOnce } from "../_shared/run-token";
import { getGoalResearchToken, researchWorkflow } from "../research/research-workflow";
import { startGoalRun } from "./start-goal-run";
import { copyLinkedPlanStep, readGoalPreparationStep } from "./steps/goal-preparation-steps";
import { recordGoalRunStep } from "./steps/record-goal-run-step";

export type GoalPreparation = { generationId: string; kind: GoalKind; researchId: string | null };

/**
 * Starts a goal's research and first run, or returns the ones it already has. The request that made
 * the goal calls it so its screen has a run to follow at once, and the follow-up that goal owes
 * calls it for a request that never got here; each start's token lets only one of them start it.
 */
export async function prepareGoal({
  goalId,
  platform,
}: {
  goalId: string;
  platform: AnalyticsPlatform | null;
}): Promise<GoalPreparation | null> {
  const goal = await readGoalPreparationStep(goalId);

  if (!goal) {
    return null;
  }

  const { kind } = goal;

  if (goal.generationId) {
    return { generationId: goal.generationId, kind, researchId: goal.researchId };
  }

  if (goal.copiesPlan) {
    await copyLinkedPlanStep(goalId);
  }

  const startedResearch =
    goal.needsResearch && !goal.researchId
      ? await startOnce(researchWorkflow, [{ goalId }], getGoalResearchToken(goalId))
      : null;

  const researchId = goal.researchId ?? startedResearch;
  const generationId = await startGoalRun({ goal: { id: goalId, kind }, platform, researchId });

  await recordGoalRunStep({
    clearFailure: false,
    expectedGenerationId: null,
    generationId,
    goalId,
  });

  return { generationId, kind, researchId };
}
