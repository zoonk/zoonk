import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { startPairLevelTest } from "./goal-ahead";
import { resolveGoalAudience } from "./goal-audience";
import { waitForGraphInputs } from "./goal-content-inputs";
import { type GoalContentInput } from "./goal-content-workflow";
import { type BuiltCurriculum, buildCurriculum } from "./goal-curriculum";
import { hasOpening, openGoal, readOwnOpening, stageAudienceOpening } from "./goal-opening";
import { type GoalRunContext } from "./goal-run-context";
import { prepareWarmUp } from "./goal-warm-up";
import {
  classifyGoalScopeStep,
  decideGoalScopeStep,
  keepMaterialPrivate,
} from "./steps/goal-curriculum-steps";

type BuiltPlan = {
  curriculum: BuiltCurriculum;
  /** Settles once the first lesson picked before the plan is ready, or nothing more will report it. */
  firstLesson: Promise<unknown>;
  /** That lesson; null when the plan picks the first one. */
  firstLessonId: string | null;
  inputs: GoalCurriculumInputs;
  researchId: string | null;
  scope: CurriculumScope;
};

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

  const [inputs] = await Promise.all([
    decided.then((scope) =>
      waitForGraphInputs({
        initial,
        researchId: input.researchId,
        scope: keepMaterialPrivate({ inputs: initial, scope }),
      }),
    ),
    rebuild ? null : startPairLevelTest({ context, goal: initial.goal }),
  ]);

  if (!inputs || inputs.hasPlanGraph !== rebuild) {
    return null;
  }

  const scopedInputs = input.audience
    ? { ...inputs, sourceCourse: null, startedCourse: null }
    : inputs;

  const scope = keepMaterialPrivate({ inputs: scopedInputs, scope: await decided });
  const researchId = input.researchId ?? null;

  const replacement = input.audience
    ? stageAudienceOpening({ audience: input.audience, context, inputs: scopedInputs, scope })
    : null;

  const opening =
    !replacement && hasOpening({ inputs: scopedInputs, rebuild })
      ? openGoal({ context, inputs: scopedInputs, scope })
      : null;

  const { goalId } = input;

  const toPlan =
    inputs.goal.kind === "language"
      ? { readOwnOpening: () => readOwnOpening({ goalId, opening, scope }) }
      : {
          opening:
            replacement?.skill ??
            (rebuild ? readOwnOpening({ goalId, opening: null, scope }) : opening?.skill),
        };

  const curriculum = await buildCurriculum({
    context,
    followUp: input.followUp,
    inputs: scopedInputs,
    ...toPlan,
    rebuild,
    replacementOpening: replacement?.playable,
    researchId,
    scope,
  }).catch(async (error: unknown) => {
    // The first lesson's run outlives this one once it has started.
    // oxlint-disable-next-line zoonk/no-silent-catch -- Only waits for those starts to end: each reports its own failure, and the build's error is rethrown.
    await Promise.allSettled([opening?.started, replacement?.playable]);
    throw error;
  });

  return {
    curriculum,
    firstLesson: opening?.settled ?? Promise.resolve(),
    firstLessonId: (await opening?.lessonId) ?? null,
    inputs,
    researchId,
    scope,
  };
}

async function decideBuildScope({
  context,
  initial,
  input,
}: {
  context: GoalRunContext;
  initial: GoalCurriculumInputs;
  input: GoalContentInput;
}): Promise<CurriculumScope> {
  if (input.audience) {
    const audience = input.audience === "practitioner" ? "practitioner" : null;

    const inputs = {
      ...initial,
      goal: { ...initial.goal, audience },
      sourceCourse: null,
      startedCourse: null,
    } satisfies GoalCurriculumInputs;

    return decideGoalScopeStep({ ...context, inputs });
  }

  if (
    input.rebuild ||
    initial.goal.kind !== "learn" ||
    initial.hasMaterial ||
    initial.sourceCourse ||
    initial.startedCourse
  ) {
    return decideGoalScopeStep({ ...context, inputs: initial });
  }

  const classified = await classifyGoalScopeStep({ ...context, inputs: initial });

  const audience = classified.ownerId
    ? null
    : await resolveGoalAudience({ analytics: context.analytics, goalId: input.goalId });

  return decideGoalScopeStep({
    ...context,
    classified,
    inputs: { ...initial, goal: { ...initial.goal, audience } },
  });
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
  const decided = decideBuildScope({ context, initial, input });

  const warmUp =
    input.rebuild || input.audience
      ? Promise.resolve(null)
      : decided
          // oxlint-disable-next-line zoonk/no-silent-catch -- A scope that can't be decided fails the plan build, which reports it.
          .catch(() => null)
          .then(
            (scope) =>
              scope &&
              prepareWarmUp({
                context,
                goalId: input.goalId,
                scope: keepMaterialPrivate({ inputs: initial, scope }),
              }),
          );

  const plan = buildScopedPlan({ context, decided, initial, input });
  return { plan, warmUp };
}
