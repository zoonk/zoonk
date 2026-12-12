import { loadResearchGoal } from "@zoonk/core/library/sources/plan-research";

export async function loadResearchGoalStep(input: Parameters<typeof loadResearchGoal>[0]) {
  "use step";
  return loadResearchGoal(input);
}
