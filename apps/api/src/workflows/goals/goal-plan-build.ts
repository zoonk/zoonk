import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { ensureExamWords } from "../research/exam-words";
import { startPairLevelTest } from "./goal-ahead";
import { waitForGraphInputs } from "./goal-content-inputs";
import { type GoalContentInput } from "./goal-content-workflow";
import { type BuiltCurriculum, buildCurriculum } from "./goal-curriculum";
import { hasOpening, openGoal } from "./goal-opening";
import { type GoalRunContext } from "./goal-run-context";
import { prepareWarmUp } from "./goal-warm-up";
import {
  decideGoalScopeStep,
  keepMaterialPrivate,
  loadGraphInputsStep,
} from "./steps/goal-curriculum-steps";
import { readSavedGoalOpeningStep } from "./steps/goal-opening-steps";

type BuiltPlan = {
  curriculum: BuiltCurriculum;
  /** Settles once the learner's first lesson is ready, or once nothing more will report it. */
  firstLesson: Promise<unknown>;
  inputs: GoalCurriculumInputs;
  researchId: string | null;
  scope: CurriculumScope;
};

async function withExamWords({
  context,
  inputs,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
}): Promise<GoalCurriculumInputs | null> {
  const { examBlueprintId, id, language } = inputs.goal;

  if (!examBlueprintId) {
    return inputs;
  }

  const needed = await ensureExamWords({
    analytics: { ...context.analytics, contentScope: "shared" },
    examBlueprintId,
    language,
    wait: "learner",
  });

  return needed ? loadGraphInputsStep(id) : inputs;
}

async function buildScopedPlan({
  context,
  decided,
  initial,
  input,
}: {
  context: GoalRunContext;
  decided: Promise<CurriculumScope>;
  initial: GoalCurriculumInputs;
  input: GoalContentInput;
}): Promise<BuiltPlan | null> {
  const rebuild = Boolean(input.rebuild);

  const [waited] = await Promise.all([
    decided.then((scope) =>
      waitForGraphInputs({
        initial,
        researchId: input.researchId,
        scope: keepMaterialPrivate({ inputs: initial, scope }),
      }),
    ),
    rebuild ? null : startPairLevelTest({ context, goal: initial.goal }),
  ]);

  const inputs =
    waited && waited.goal.examBlueprintId !== initial.goal.examBlueprintId
      ? await withExamWords({ context, inputs: waited })
      : waited;

  if (!inputs || inputs.hasPlanGraph !== rebuild) {
    return null;
  }

  const scope = keepMaterialPrivate({ inputs, scope: await decided });
  const researchId = input.researchId ?? null;
  const opening = hasOpening({ inputs, rebuild }) ? openGoal({ context, inputs, scope }) : null;

  const curriculum = await buildCurriculum({
    context,
    followUp: input.followUp,
    inputs,
    opening: rebuild
      ? readSavedGoalOpeningStep(input.goalId, scope.country ?? null).then(
          (saved) => saved?.skill ?? null,
        )
      : opening?.skill,
    rebuild,
    researchId,
    scope,
  }).catch(async (error: unknown) => {
    // The first lesson's run outlives this one once it has started.
    await opening?.started;
    throw error;
  });

  return {
    curriculum,
    firstLesson: opening?.settled ?? Promise.resolve(),
    inputs,
    researchId,
    scope,
  };
}

export function buildPlan({
  context,
  initial,
  input,
}: {
  context: GoalRunContext;
  initial: GoalCurriculumInputs;
  input: GoalContentInput;
}) {
  const preparation = withExamWords({ context, inputs: initial }).then((inputs) =>
    inputs ? { decided: decideGoalScopeStep({ ...context, inputs }), inputs } : null,
  );

  const warmUp = input.rebuild
    ? Promise.resolve(null)
    : preparation
        .then(
          async (ready) =>
            ready &&
            prepareWarmUp({
              context,
              goalId: input.goalId,
              scope: keepMaterialPrivate({ inputs: ready.inputs, scope: await ready.decided }),
            }),
        )
        .catch(() => null);

  const plan = preparation.then(
    (ready) =>
      ready && buildScopedPlan({ context, decided: ready.decided, initial: ready.inputs, input }),
  );

  return { plan, warmUp };
}
