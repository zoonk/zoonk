import "server-only";
import { type PlanSetupTask, listOf, prisma } from "@zoonk/db";
import { applyPlacementToNewPlan } from "../learner/placement/_utils/apply-placement";
import { startFocusTestSummary } from "../learner/placement/_utils/settle-focus-test";
import { PlanSetupTaskEndedError, isPlanSetupTaskOwed } from "./_utils/plan-setup-tasks";
import { askAboutNoticeDay } from "./notice-plan-change";
import { placeInstrumentLevel } from "./place-instrument-level";
import { refreshGoalPath } from "./refresh-goal-path";

export { type PlanSetupTask } from "@zoonk/db";

const SETUP_ORDER: readonly PlanSetupTask[] = ["placement", "notice"];

/** No test places an instrument's learner: their level answer does. */
async function placeNewInstrumentPlan(goalId: string): Promise<void> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select("id")
    .include("primaryCourse", (primaryCourse) => primaryCourse.select("instrument"))
    .first();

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

const SETUP_TASKS: Record<PlanSetupTask, (goalId: string) => Promise<void>> = {
  notice: askAboutNoticeDay,
  placement: placeNewPlan,
};

function toSetupOrder(tasks: readonly PlanSetupTask[]): PlanSetupTask[] {
  return SETUP_ORDER.filter((task) => tasks.includes(task));
}

async function runOwedTask({
  goalId,
  run,
  task,
}: {
  goalId: string;
  run: () => Promise<void>;
  task: PlanSetupTask;
}): Promise<void> {
  if (!(await isPlanSetupTaskOwed({ goalId, task }))) {
    return;
  }

  await run().catch((error: unknown) => {
    if (!(error instanceof PlanSetupTaskEndedError)) {
      throw error;
    }
  });
}

export function runPlanSetupTask({
  goalId,
  task,
}: {
  goalId: string;
  task: PlanSetupTask;
}): Promise<void> {
  return runOwedTask({ goalId, run: () => SETUP_TASKS[task](goalId), task });
}

export async function listPlanSetupTasks(goalId: string): Promise<PlanSetupTask[]> {
  const plan = await prisma.orm.public.Plan.where({ goalId }).select("setupTasks").first();
  return toSetupOrder(listOf(plan?.setupTasks ?? null));
}
