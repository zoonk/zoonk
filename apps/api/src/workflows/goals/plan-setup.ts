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
  return tasks.reduce<Promise<unknown>>(
    (previous, task) =>
      previous.then(() =>
        // oxlint-disable-next-line zoonk/no-silent-catch -- The task stays owed and runs again with the goal's next run.
        runPlanSetupTaskStep({ goalId, task }).catch(() => null),
      ),
    Promise.resolve(),
  );
}
