import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { isBuiltBeforeResearch } from "./goal-content-inputs";
import { reconcileStoredPlan } from "./goal-research-reconcile";
import { type GoalRunContext } from "./goal-run-context";
import { decideGoalScopeStep } from "./steps/goal-curriculum-steps";
import { loadStoredCurriculumStep } from "./steps/stored-plan-steps";

export async function reconcileRestartedResearch({
  context,
  inputs,
  researchId,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  researchId?: string | null;
}): Promise<void> {
  if (!researchId || !isBuiltBeforeResearch({ inputs, researchId })) {
    return;
  }

  const curriculum = await loadStoredCurriculumStep({ goalId: inputs.goal.id, researchId });

  if (!curriculum) {
    return;
  }

  const scope = await decideGoalScopeStep({ ...context, inputs });
  await reconcileStoredPlan({ context, curriculum, inputs, researchId, scope });
}
