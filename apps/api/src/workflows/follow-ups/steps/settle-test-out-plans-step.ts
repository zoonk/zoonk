import { settleTestOutPlans } from "@zoonk/core/learner/test-out/settle-test-out-plans";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";

export async function settleTestOutPlansStep(
  input: Parameters<typeof settleTestOutPlans>[0],
): Promise<PlanStepOutcome<void>> {
  "use step";

  return catchPlanConflict(() => settleTestOutPlans(input));
}
