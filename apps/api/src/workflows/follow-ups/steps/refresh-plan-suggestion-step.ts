import { proposeBalancedLanguageFocus } from "@zoonk/core/plans/propose-balanced-language-focus";
import { refreshPlanSuggestion } from "@zoonk/core/plans/refresh-plan-suggestion";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";

export async function refreshPlanSuggestionStep(
  input: Parameters<typeof refreshPlanSuggestion>[0] & { focus?: "balanced" },
): Promise<PlanStepOutcome<void>> {
  "use step";

  return catchPlanConflict(() =>
    input.focus === "balanced" ? proposeBalancedLanguageFocus(input) : refreshPlanSuggestion(input),
  );
}
