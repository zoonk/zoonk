import { reportFromWorkflow } from "../_shared/workflow-report";
import { listNoticeGoalsStep } from "../goals/steps/notice-steps";

/** Runs `update` on each active goal following the exam, one at a time, reporting a failed one. */
export async function forEachNoticeGoal({
  examBlueprintId,
  exceptGoalId,
  update,
}: {
  examBlueprintId: string;
  exceptGoalId: string | null;
  update: (goalId: string) => Promise<void>;
}): Promise<void> {
  let after: string | null = null;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the last one's goal.
    const page = await listNoticeGoalsStep({ after, examBlueprintId, exceptGoalId });

    for (const goalId of page.goalIds) {
      try {
        // oxlint-disable-next-line no-await-in-loop -- One plan change per blueprint at a time.
        await update(goalId);
      } catch (error) {
        // oxlint-disable-next-line no-await-in-loop -- Report a failed goal before continuing.
        await reportFromWorkflow("Repairing a goal's plan from its notice failed", {
          details: { examBlueprintId, goalId },
          error,
        });
      }
    }

    after = page.next;
  } while (after);
}
