import { type PlanSetupTask } from "@zoonk/core/plans/plan-setup";
import { runPlanSetupTaskStep } from "./steps/goal-plan-steps";

/** A task that still fails stays owed for the goal's next run, so this run goes on without it. */
export function setUpPlan({
  goalId,
  tasks,
}: {
  goalId: string;
  tasks: readonly PlanSetupTask[];
}): Promise<unknown> {
  return tasks
    .filter((task) => task !== "routine")
    .reduce<Promise<unknown>>(
      (previous, task) =>
        previous.then(() => runPlanSetupTaskStep({ goalId, task }).catch(() => null)),
      Promise.resolve(),
    );
}
