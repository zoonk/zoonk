import { createGoalPath } from "../create-goal-plan";
import { focusWeakTopics } from "../focus-weak-topics";
import { listPlanSetupTasks, runPlanSetupTask } from "../plan-setup";

export async function setUpPlanInSteps(goalId: string): Promise<void> {
  for (const task of await listPlanSetupTasks(goalId)) {
    // oxlint-disable-next-line no-await-in-loop -- Each task reads the plan the previous task saved.
    await (task === "focus"
      ? focusWeakTopics({ goalId, places: [] })
      : runPlanSetupTask({ goalId, task }));
  }
}

export async function createSetUpGoalPlan(
  input: Parameters<typeof createGoalPath>[0],
): Promise<void> {
  await createGoalPath(input);
  await setUpPlanInSteps(input.goalId);
}
