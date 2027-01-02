import { type PlanSetupTask } from "@zoonk/core/plans/plan-setup";
import { listPlanSetupTasksStep, runPlanSetupTaskStep } from "./steps/goal-plan-steps";
import {
  focusWeakTopicsStep,
  listOwedWeakTopicsStep,
  placeWeakTopicStep,
} from "./steps/weak-topic-steps";

/** A topic whose call fails for good is left out, so it never holds back the others. */
async function focusWeakTopics(goalId: string): Promise<void> {
  const topics = await listOwedWeakTopicsStep(goalId);

  const placed = await Promise.all(
    // oxlint-disable-next-line zoonk/no-silent-catch -- The plan keeps the topic's lessons where they were, and the learner can focus it there.
    topics.map((topic) => placeWeakTopicStep({ goalId, topic }).catch(() => null)),
  );

  await focusWeakTopicsStep({ goalId, places: placed.filter((place) => place !== null) });
}

function runTask({ goalId, task }: { goalId: string; task: PlanSetupTask }): Promise<void> {
  return task === "focus" ? focusWeakTopics(goalId) : runPlanSetupTaskStep({ goalId, task });
}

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
        runTask({ goalId, task }).catch(() => null),
      ),
    Promise.resolve(),
  );
}

/** What's still owed once the notice's reading landed. Whether anything was. */
export async function setUpOwed(goalId: string): Promise<boolean> {
  const tasks = await listPlanSetupTasksStep(goalId);
  await setUpPlan({ goalId, tasks });
  return tasks.length > 0;
}
