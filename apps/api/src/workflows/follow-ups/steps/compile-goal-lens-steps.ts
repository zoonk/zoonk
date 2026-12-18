import { finishGoalLens, writeGoalLens } from "@zoonk/core/profile/lens/compile-goal-lens";

export async function writeGoalLensStep(task: Parameters<typeof writeGoalLens>[0]) {
  "use step";
  return writeGoalLens(task);
}

export async function finishGoalLensStep(input: Parameters<typeof finishGoalLens>[0]) {
  "use step";
  await finishGoalLens(input);
}
