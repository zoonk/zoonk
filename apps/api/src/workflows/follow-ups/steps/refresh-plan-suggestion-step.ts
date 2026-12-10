import { proposeBalancedLanguageFocus } from "@zoonk/core/plans/propose-balanced-language-focus";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";

export async function refreshPlanSuggestionStep(
  input: Parameters<typeof proposeBalancedLanguageFocus>[0],
): Promise<PlanStepOutcome<void>> {
  "use step";

  return catchPlanConflict(() => proposeBalancedLanguageFocus(input));
}
