import "server-only";
import { type PlanSetupTask, db } from "@zoonk/db";
import { applyPlacementToNewPlan } from "../learner/placement/_utils/apply-placement";
import { startFocusTestSummary } from "../learner/placement/_utils/settle-focus-test";
import { PlanSetupTaskEndedError, isPlanSetupTaskOwed } from "./_utils/plan-setup-tasks";
import { askAboutNoticeDay } from "./notice-plan-change";
import { placeInstrumentLevel } from "./place-instrument-level";
import { refreshGoalPath } from "./refresh-goal-path";

export { type PlanSetupTask } from "@zoonk/db";

/** `focus` calls a model for each topic, so its run has steps of its own (`focus-weak-topics.ts`). */
type StepTask = Exclude<PlanSetupTask, "focus">;

const SETUP_ORDER: readonly PlanSetupTask[] = ["focus", "placement", "notice"];

/** No test places an instrument's learner: their level answer does. */
async function placeNewInstrumentPlan(goalId: string): Promise<void> {
  const goal = await db.query.goals.findFirst({
    columns: {},
    where: { id: goalId },
    with: { primaryCourse: { columns: { instrument: true } } },
  });

  if (goal?.primaryCourse?.instrument) {
    await refreshGoalPath({ goalId, selectUpdate: placeInstrumentLevel });
  }
}

/** `applyPlacementToNewPlan` ends the task, so what a retry must run again comes before it. */
async function placeNewPlan(goalId: string): Promise<void> {
  await startFocusTestSummary(goalId);
  await placeNewInstrumentPlan(goalId);
  await applyPlacementToNewPlan(goalId);
}

const SETUP_TASKS: Record<StepTask, (goalId: string) => Promise<void>> = {
  notice: askAboutNoticeDay,
  placement: placeNewPlan,
};

function toSetupOrder(tasks: readonly PlanSetupTask[]): PlanSetupTask[] {
  return SETUP_ORDER.filter((task) => tasks.includes(task));
}

export async function runPlanSetupTask({
  goalId,
  task,
}: {
  goalId: string;
  task: StepTask;
}): Promise<void> {
  if (!(await isPlanSetupTaskOwed({ goalId, task }))) {
    return;
  }

  await SETUP_TASKS[task](goalId).catch((error: unknown) => {
    if (!(error instanceof PlanSetupTaskEndedError)) {
      throw error;
    }
  });
}

export async function listPlanSetupTasks(goalId: string): Promise<PlanSetupTask[]> {
  const plan = await db.query.plans.findFirst({ columns: { setupTasks: true }, where: { goalId } });
  return toSetupOrder(plan?.setupTasks ?? []);
}
