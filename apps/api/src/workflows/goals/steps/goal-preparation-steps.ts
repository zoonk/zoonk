import { readGoalPreparation, recordInitialResearch } from "@zoonk/core/goals/goal-preparation";

export async function loadPreparationStep(goalId: string) {
  "use step";

  return readGoalPreparation(goalId);
}

export async function recordInitialResearchStep(
  input: Parameters<typeof recordInitialResearch>[0],
) {
  "use step";

  await recordInitialResearch(input);
}
