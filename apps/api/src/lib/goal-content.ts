import "server-only";
import { prepareNewGoal } from "@/workflows/goals/prepare-new-goal";
import { type GoalGeneration, type GoalRef, startGoalRun } from "@/workflows/goals/start-goal-run";
import { getRequestPlatform } from "@zoonk/core/analytics/request-platform";
import { type SavedRuns } from "@zoonk/core/goals/create-goals";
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

  if (!previous.generationId && !goal.followUp && !researchId) {
    const prepared = await prepareNewGoal({ goalId: goal.id });

    if (prepared?.generation) {
      return prepared.generation;
    }
  }

  const generation = await startGoalRun({ goal, platform: await getRequestPlatform(), researchId });

  await recordGoalGeneration({
    clearFailure: false,
    expectedGenerationId: previous.generationId,
    followUp: goal.followUp,
    generationId: generation.generationId,
    goalId: goal.id,
  });

  return generation;
}

async function deliverGoal(goal: GoalRef, resume: boolean) {
  const { data, error } = await safeAsync(() => prepareNewGoal({ goalId: goal.id, resume }));

  if (error) {
    reportFailure("A goal's run didn't start", { error, tags: { "goal.id": goal.id } });
  }

  return data;
}

/** A repeated card or next level can predate transactional preparation. */
export async function startGoalWork(
  goals: readonly GoalRef[],
  { resume = false, saved = [] }: { resume?: boolean; saved?: readonly SavedRuns[] } = {},
) {
  const results = await Promise.all(
    goals.map(async (goal) => {
      const previous = saved.find((run) => run.goalId === goal.id);

      if (previous?.generationId) {
        const generation: GoalGeneration = {
          generationId: previous.generationId,
          goalId: goal.id,
          kind: goal.kind === "explain" ? "explanation" : "curriculum",
        };

        return {
          generation,
          research: previous.researchId
            ? { goalId: goal.id, researchId: previous.researchId }
            : null,
        };
      }

      return deliverGoal(goal, resume || Boolean(previous));
    }),
  );

  return {
    generations: results.flatMap((result) => result?.generation ?? []),
    research: results.flatMap((result) => result?.research ?? []),
  };
}
