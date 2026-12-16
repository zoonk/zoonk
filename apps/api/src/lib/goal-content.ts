import "server-only";
import { type GoalPreparation, prepareGoal } from "@/workflows/goals/prepare-goal";
import {
  type GoalGeneration,
  type GoalRef,
  startGoalRun,
  toGoalGeneration,
} from "@/workflows/goals/start-goal-run";
import { getRequestPlatform } from "@zoonk/core/analytics/request-platform";
import { getGoalGenerationId } from "@zoonk/core/goals/get-goal-generation-id";
import { recordGoalGeneration } from "@zoonk/core/goals/record-goal-generation";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";

/** The run is saved on the goal before this answers, so the goal's screens follow it at once. */
export async function startGoalGeneration({
  goal,
  researchId = null,
}: {
  goal: GoalRef;
  researchId?: string | null;
}): Promise<GoalGeneration> {
  const previous = await getGoalGenerationId({ goalId: goal.id });

  if (previous.status !== "ready") {
    throw new Error("The goal is no longer available to start.");
  }

  const platform = await getRequestPlatform();

  // A goal whose first run never started may also miss its research and its shared plan's copy.
  const prepared =
    previous.generationId || researchId || goal.followUp
      ? null
      : await prepareGoal({ goalId: goal.id, platform });

  if (prepared) {
    return toGoalGeneration(goal, prepared.generationId);
  }

  const generationId = await startGoalRun({ goal, platform, researchId });

  await recordGoalGeneration({
    clearFailure: false,
    expectedGenerationId: previous.generationId,
    followUp: goal.followUp,
    generationId,
    goalId: goal.id,
  });

  return toGoalGeneration(goal, generationId);
}

async function prepareGoalOrReport(
  input: Parameters<typeof prepareGoal>[0],
): Promise<GoalPreparation | null> {
  const { data, error } = await safeAsync(() => prepareGoal(input));

  if (error) {
    reportFailure("A goal's preparation didn't start", {
      error,
      tags: { "goal.id": input.goalId },
    });
  }

  return data;
}

/** A start that fails never undoes the goal, whose preparation stays owed. */
export async function prepareGoals(goals: readonly Pick<GoalRef, "id">[]) {
  const platform = await getRequestPlatform();

  const prepared = await Promise.all(
    goals.map(async ({ id }) => ({ id, run: await prepareGoalOrReport({ goalId: id, platform }) })),
  );

  return {
    generations: prepared.flatMap(({ id, run }) =>
      run ? [toGoalGeneration({ id, kind: run.kind }, run.generationId)] : [],
    ),
    research: prepared.flatMap(({ id, run }) =>
      run?.researchId ? [{ goalId: id, researchId: run.researchId }] : [],
    ),
  };
}
