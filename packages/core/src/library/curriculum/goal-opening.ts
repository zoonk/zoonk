import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { buildsBoundedPath } from "@zoonk/ai/tasks/curriculum/_utils/bounded-path";
import { generateGoalOpening } from "@zoonk/ai/tasks/curriculum/goal-opening";
import { type CurriculumAnalytics, type CurriculumScope, getScopeModel } from "./curriculum-scope";
import { type GoalCurriculumInputs } from "./goal-curriculum-inputs";
import { toScopedGraphPrompt } from "./shared-graph-prompt";

/** A bounded ask, a product or the learner's own material opens on its own first step, not the subject's. */
function startsSubject(prompt: ReturnType<typeof toScopedGraphPrompt>): boolean {
  return (
    !prompt.hasMaterial && !prompt.product && !buildsBoundedPath({ ...prompt, goalKind: "learn" })
  );
}

/**
 * Internal workflow bridge: the inputs and scope are the ones the goal's skill graph reads, so a
 * shared opening gets only the goal's general form, never the learner's words.
 */
export async function writeGoalOpening({
  analytics,
  inputs,
  scope,
}: {
  analytics?: CurriculumAnalytics;
  inputs: GoalCurriculumInputs;
  scope: CurriculumScope;
}) {
  const prompt = toScopedGraphPrompt({ inputs, scope });

  const { data, provenance } = await generateGoalOpening({
    ...prompt,
    analytics,
    libraryInput: !scope.ownerId,
    model: getScopeModel(scope),
    serviceTier: chooseServiceTier({ wait: "learner" }),
  });

  return { ...data, provenance, startsSubject: startsSubject(prompt) };
}
