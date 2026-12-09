import { refreshGoalPath } from "@zoonk/core/plans/refresh-goal-path";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";

export async function refreshPathStep({
  goalId,
}: {
  goalId: string;
}): Promise<PlanStepOutcome<void>> {
  "use step";

  return catchPlanConflict(async () => {
    await refreshGoalPath({ goalId, onConflict: "throw" });
  });
}
