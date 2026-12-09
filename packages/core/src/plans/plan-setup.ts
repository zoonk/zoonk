import "server-only";
import { type PlanSetupTask, prisma } from "@zoonk/db";
import { applyPlacementToNewPlan } from "../learner/placement/_utils/apply-placement";
import { startFocusTestSummary } from "../learner/placement/_utils/settle-focus-test";
import { PlanSetupTaskEndedError, isPlanSetupTaskOwed } from "./_utils/plan-setup-tasks";
import { askAboutNoticeDay } from "./notice-plan-change";

export { type PlanSetupTask } from "@zoonk/db";

const SETUP_ORDER: readonly PlanSetupTask[] = ["placement", "notice"];

/** The summary first: the placement task ends itself, and a retry writes the summary again. */
async function placeNewPlan(goalId: string): Promise<void> {
  await startFocusTestSummary(goalId);
  await applyPlacementToNewPlan(goalId);
}

const SETUP_TASKS: Record<Exclude<PlanSetupTask, "routine">, (goalId: string) => Promise<void>> = {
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
  task: Exclude<PlanSetupTask, "routine">;
}): Promise<void> {
  return runOwedTask({ goalId, run: () => SETUP_TASKS[task](goalId), task });
}

export async function listPlanSetupTasks(goalId: string): Promise<PlanSetupTask[]> {
  const plan = await prisma.plan.findUnique({ select: { setupTasks: true }, where: { goalId } });
  return toSetupOrder(plan?.setupTasks ?? []);
}
