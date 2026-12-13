import { getLessonGenerationStates } from "@zoonk/core/library/generation/lesson-generation-state";
import { type GoalPreparation, listGoalPreparation } from "@zoonk/core/lookahead/goal-preparation";
import {
  type PlanGenerationManifest,
  createPlanGenerationManifest,
} from "@zoonk/core/lookahead/speculative-lessons";
import { ensureOpenSetFor } from "@zoonk/core/sets/ensure-open-set-for";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";

export async function listGoalPreparationStep(
  input: Parameters<typeof listGoalPreparation>[0],
): Promise<GoalPreparation> {
  "use step";

  return listGoalPreparation(input);
}

export async function createSessionGenerationManifestStep(input: {
  goalId: string;
  lessonIds: string[];
}): Promise<PlanStepOutcome<PlanGenerationManifest | null>> {
  "use step";

  if (input.lessonIds.length === 0) {
    return { conflict: false, value: null };
  }

  return catchPlanConflict(() => createPlanGenerationManifest(input));
}

export async function countLessonsBeingWrittenStep(lessonIds: string[]): Promise<number> {
  "use step";

  const states = await getLessonGenerationStates(lessonIds);

  return [...states.values()].filter(
    (state) => state.status === "notStarted" || state.status === "generating",
  ).length;
}

export async function ensureOpenSetStep(input: Parameters<typeof ensureOpenSetFor>[0]) {
  "use step";

  await ensureOpenSetFor(input);
}
