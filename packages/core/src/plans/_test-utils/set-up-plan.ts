import { createGoalPath } from "../create-goal-plan";
import { listPlanSetupTasks, runPlanSetupTask } from "../plan-setup";

export async function setUpPlanInSteps(goalId: string): Promise<void> {
  for (const task of await listPlanSetupTasks(goalId)) {
    if (task !== "routine") {
      // oxlint-disable-next-line no-await-in-loop -- Each task reads the plan the previous task saved.
      await runPlanSetupTask({ goalId, task });
    }
  }
}

export async function createSetUpGoalPlan(
  input: Parameters<typeof createGoalPath>[0],
): Promise<void> {
  await createGoalPath(input);
  await setUpPlanInSteps(input.goalId);
}
