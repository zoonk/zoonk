import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { type GoalRebuildFollowUp } from "@zoonk/core/goals/goal-rebuild-follow-up";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { GOAL_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { type GoalAudienceChoice } from "@zoonk/db/enums";
import { getWorkflowMetadata } from "workflow";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { closeStepStream } from "../_shared/stream-status";
import { settle } from "../_shared/workflow-report";
import { waitForGoalAnswer } from "../brands/problems/start-answer";
import { findHoldStep } from "../brands/steps/hold-steps";
import { startGoalCovers } from "../lessons/lesson-covers-workflow";
import { startExamPages } from "../pages/start-exam-pages";
import { updateCoursesBehind } from "../products/product-releases";
import { ensureExamWords } from "../research/steps/exam-words-steps";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import { prepareAhead, startPairLevelTest } from "./goal-ahead";
import { isBuiltBeforeResearch, waitForContentCountry } from "./goal-content-inputs";
import { type FirstStop, openWithFirstStop } from "./goal-first-stop";
import { type LikelyLessons, followPlanStart } from "./goal-lookahead";
import { outlinePlanAhead } from "./goal-outlines";
import { preparePlanPlacement } from "./goal-placement-items";
import { buildPlan } from "./goal-plan-build";
import { reconcileResearch, reconcileStoredPlan } from "./goal-research-reconcile";
import { type GoalRunContext } from "./goal-run-context";
import { setUpPlan } from "./plan-setup";
import { isPlanPreparedStep, recordGoalBuildFailureStep } from "./steps/goal-build-outcome-steps";
import { decideGoalScopeStep, loadGoalCurriculumStep } from "./steps/goal-curriculum-steps";
import { listPlanSetupTasksStep, prepareCourseGoalPlanStep } from "./steps/goal-plan-steps";
import { goalProgressStep } from "./steps/goal-progress-step";
import { recordGoalRunStep } from "./steps/record-goal-run-step";
import { loadStoredCurriculumStep } from "./steps/stored-plan-steps";

export type GoalContentInput = {
  audience?: GoalAudienceChoice;
  followUp?: GoalRebuildFollowUp;
  goalId: string;
  researchId?: string | null;
  /** The learner's upload answered research's ask after the plan was built. */
  rebuild?: boolean;
  platform?: AnalyticsPlatform | null;
};

export type GoalContentResult = {
  goalId: string;
  status: "built" | "missing" | "prepared" | "ready";
  speculativeLessonIds: string[];
};

export function getGoalContentToken({
  goalId,
  rebuild,
}: Pick<GoalContentInput, "goalId" | "rebuild">): string {
  return `goal-${rebuild ? "rebuild" : "content"}:${goalId}`;
}

async function reportBuildFailure({
  context,
  goalId,
  last = true,
}: {
  context: GoalRunContext;
  goalId: string;
  last?: boolean;
}) {
  await Promise.all([
    goalProgressStep(
      {
        entityId: goalId,
        reason: "aiGenerationFailed",
        status: "error",
        step: WORKFLOW_ERROR_STEP,
      },
      { last },
    ),
    recordGoalBuildFailureStep({ generationId: context.workflowRunId, goalId }),
    trackGenerationFailedStep({
      analytics: context.analytics,
      contentKind: "curriculum",
      task: "goal-content",
    }),
  ]);
}

async function reconcileRestartedResearch({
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

async function finishReadyPlan({ goalId, platform }: GoalContentInput): Promise<GoalContentResult> {
  await goalProgressStep(
    { entityId: goalId, status: "completed", step: GOAL_READY_STEP },
    { last: true },
  );

  await startGoalCovers({ goalId, platform });

  return { goalId, speculativeLessonIds: [], status: "ready" };
}

/** Every lesson is ready, and no question places the learner, so the plan only settles its setup. */
async function finishInstrumentPlan(input: GoalContentInput): Promise<GoalContentResult> {
  const { goalId } = input;
  await setUpPlan({ goalId, tasks: await listPlanSetupTasksStep(goalId) });
  return finishReadyPlan(input);
}

async function prepareExistingPlan({
  context,
  firstStop,
  inputs,
  researchId,
}: {
  context: GoalRunContext;
  firstStop: FirstStop;
  inputs: GoalCurriculumInputs;
  researchId?: string | null;
}): Promise<GoalContentResult> {
  const goalId = inputs.goal.id;

  await setUpPlan({ goalId, tasks: await listPlanSetupTasksStep(goalId) });

  if (await isPlanPreparedStep(goalId)) {
    const ready = await finishReadyPlan({ goalId, platform: context.analytics.platform });
    await reconcileRestartedResearch({ context, inputs, researchId });
    return ready;
  }

  await outlinePlanAhead({ context, forGuest: inputs.isGuest, goalId });
  await goalProgressStep({ entityId: goalId, status: "started", step: "prepareFirstLessons" });

  const [[{ firstLesson, started }]] = await Promise.all([
    prepareAhead({
      context,
      inputs,
      opened: firstStop.opened,
      rebuild: false,
      reportedLessonId: null,
    }),
    preparePlanPlacement({ context, goalId }),
    startPairLevelTest({ context, goal: inputs.goal }),
  ]);

  await goalProgressStep({ entityId: goalId, status: "completed", step: GOAL_READY_STEP });

  await Promise.all([
    firstLesson.then(() => closeStepStream()),
    firstStop.finished,
    followPlanStart({ context, inputs, started }),
    reconcileRestartedResearch({ context, inputs, researchId }),
  ]);

  return { goalId, speculativeLessonIds: started, status: "prepared" };
}

async function prepareAheadOfLearner({
  context,
  inputs,
  rebuild,
  reportedLessonId,
}: {
  context: GoalRunContext;
  inputs: GoalCurriculumInputs;
  rebuild: boolean;
  reportedLessonId: string | null;
}): Promise<LikelyLessons> {
  const goalId = inputs.goal.id;

  await goalProgressStep({ entityId: goalId, status: "started", step: "prepareFirstLessons" });
  const [lessons] = await prepareAhead({ context, inputs, rebuild, reportedLessonId });
  await goalProgressStep({ entityId: goalId, status: "completed", step: GOAL_READY_STEP });
  return lessons;
}

async function buildGoal({
  context,
  initial,
  input,
}: {
  context: GoalRunContext;
  initial: GoalCurriculumInputs;
  input: GoalContentInput;
}): Promise<GoalContentResult> {
  const { goalId } = input;
  const rebuild = Boolean(input.rebuild);

  const built = await buildPlan({ context, initial, input }).catch(async (error: unknown) => {
    try {
      await reportBuildFailure({ context, goalId, last: false });
    } finally {
      await closeStepStream();
    }

    throw error;
  });

  if (!built) {
    try {
      await goalProgressStep({ entityId: goalId, status: "completed", step: GOAL_READY_STEP });
    } finally {
      await closeStepStream();
    }

    return { goalId, speculativeLessonIds: [], status: "ready" };
  }

  const { curriculum, firstLesson, firstLessonId, inputs, researchId, scope } = built;

  const prepared = prepareAheadOfLearner({
    context,
    inputs,
    rebuild,
    reportedLessonId: firstLessonId,
  });

  const planLesson = prepared.then((lessons) => lessons.firstLesson);
  // oxlint-disable-next-line zoonk/no-silent-catch -- Only waits for these to end before closing the stream: each is awaited, or reports, where it runs.
  const closed = Promise.allSettled([firstLesson, planLesson]).then(() => closeStepStream());

  try {
    const [speculativeLessonIds] = await Promise.all([
      prepared.then(async ({ started }) => {
        if (!rebuild) {
          await followPlanStart({ context, inputs, started });
        }

        return started;
      }),
      rebuild ? null : reconcileResearch({ context, curriculum, inputs, researchId, scope }),
    ]);

    // Last, so a page for everyone never holds this learner's plan or lessons back.
    if (inputs.goal.kind === "exam") {
      await settle("examPageStart", [startExamPages({ goalId })]);
    }

    return { goalId, speculativeLessonIds, status: "built" };
  } finally {
    await closed;
  }
}

async function loadInitialCurriculum({
  input,
  workflowRunId,
}: {
  input: GoalContentInput;
  workflowRunId: string;
}) {
  await waitForMaterialReading({ goalId: input.goalId, kind: "goal" });
  await ensureExamWords({ goalId: input.goalId });
  const read = await loadGoalCurriculumStep(input.goalId);
  const initial = read ? await waitForContentCountry(read) : null;

  if (!initial) {
    return null;
  }

  const goalId = input.goalId;
  const holdId = await findHoldStep(goalId, "goal");

  const analytics = {
    distinctId: initial.goal.userId,
    goalId,
    ...(holdId && { holdId }),
    platform: input.platform,
  };

  const context = { analytics, workflowRunId };
  // Written while the plan's own lessons are still being named, since it waits for none of them.
  const firstStop = openWithFirstStop({ context, inputs: initial });

  if (input.rebuild || !initial.startedCourse || initial.hasPlanGraph) {
    return { context, firstStop, initial };
  }

  try {
    if (initial.fromCompany) {
      await waitForGoalAnswer({ analytics, goalId });
    }

    await prepareCourseGoalPlanStep({ goalId: input.goalId, platform: input.platform ?? null });
    await updateCoursesBehind([initial.startedCourse.id]);
    const prepared = await loadGoalCurriculumStep(goalId);
    return prepared ? { context, firstStop, initial: prepared } : null;
  } catch (error) {
    await reportBuildFailure({ context, goalId });
    throw error;
  }
}

export async function reportMissingGoal(goalId: string): Promise<GoalContentResult> {
  await goalProgressStep(
    { entityId: goalId, reason: "notFound", status: "error", step: WORKFLOW_ERROR_STEP },
    { last: true },
  );

  return { goalId, speculativeLessonIds: [], status: "missing" };
}

export async function goalContentWorkflow(input: GoalContentInput): Promise<GoalContentResult> {
  "use workflow";

  const { goalId } = input;
  const { workflowRunId } = getWorkflowMetadata();

  await recordGoalRunStep({ followUp: input.followUp, generationId: workflowRunId, goalId });
  await goalProgressStep({ entityId: goalId, status: "started", step: "understandGoal" });

  const loaded = await loadInitialCurriculum({ input, workflowRunId });

  if (!loaded) {
    return reportMissingGoal(goalId);
  }

  const { context, firstStop, initial } = loaded;

  if (initial.isInstrumentPlan) {
    return finishInstrumentPlan(input);
  }

  if (initial.hasPlanGraph && !input.rebuild) {
    return prepareExistingPlan({
      context,
      firstStop,
      inputs: initial,
      researchId: input.researchId,
    });
  }

  // The first build is still running, and reads the new source when it gets to the graph.
  if (!initial.hasPlanGraph && input.rebuild) {
    await goalProgressStep(
      { entityId: goalId, status: "completed", step: GOAL_READY_STEP },
      { last: true },
    );

    return { goalId, speculativeLessonIds: [], status: "ready" };
  }

  return buildGoal({ context, initial, input });
}
