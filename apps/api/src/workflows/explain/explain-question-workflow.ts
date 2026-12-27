import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { EXPLANATION_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { getImageScope } from "@zoonk/core/library/lessons/image-scope";
import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { getWorkflowMetadata } from "workflow";
import { start } from "workflow/api";
import { asGoalLearner } from "../_shared/as-goal-learner";
import { ExpectedRunFailureError } from "../_shared/expected-run-failure";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { repeatUntil } from "../_shared/repeat-until";
import { StreamedRunFailureError } from "../_shared/streamed-run-failure";
import { courseOutlineWorkflow } from "../courses/course-outline-workflow";
import { setUpPlan } from "../goals/plan-setup";
import { recordGoalBuildFailureStep } from "../goals/steps/goal-build-outcome-steps";
import { listPlanSetupTasksStep } from "../goals/steps/goal-plan-steps";
import { recordGoalRunStep } from "../goals/steps/record-goal-run-step";
import { lessonImagesWorkflow } from "../images/lesson-images-workflow";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import { explainProgressStep } from "./steps/explain-progress-step";
import {
  type QuestionSkill,
  classifyQuestionStep,
  declineQuestionStep,
  findExplanationGoFurtherStep,
  findGoFurtherCourseStep,
  isUnsafeQuestionStep,
  linkExplanationToGoalStep,
  linkGoFurtherCourseStep,
  loadExplainGoalStep,
  resolveQuestionSkillStep,
  saveExplanationStep,
  startGroundedExplanationStep,
  writeExplanationStep,
} from "./steps/explain-steps";

export type ExplainQuestionResult = {
  goalId: string;
  lessonId: string | null;
  status: "declined" | "failed" | "missing" | "ready" | "reused";
};

const MAX_WRITES = 2;

type WriteContext = Parameters<typeof writeExplanationStep>[0];

function writeChecked(context: WriteContext) {
  return repeatUntil({
    done: (written) => written.problems.length === 0,
    run: () => writeExplanationStep(context),
    times: MAX_WRITES,
  });
}

async function saveAndDraw({
  goal,
  ownerId,
  skill,
  written,
  ...context
}: WriteContext & { skill: QuestionSkill; written: Awaited<ReturnType<typeof writeChecked>> }) {
  const saved = await saveExplanationStep({
    ...written,
    goal,
    ownerId,
    skill,
    workflowRunId: context.workflowRunId,
  });

  const imageScope = getImageScope({
    owner: ownerId ? { isAnonymous: goal.isGuest } : null,
    visibility: ownerId ? "private" : "public",
  });

  if (saved.status === "saved" && imageScope) {
    await start(lessonImagesWorkflow, [
      { analytics: { ...context.analytics, contentScope: imageScope }, lessonId: saved.lessonId },
    ]);
  }

  return saved;
}

type GoFurtherCourse = Awaited<ReturnType<typeof findGoFurtherCourseStep>>;

async function linkGoFurther({
  course,
  goal,
  lessonId,
}: {
  course: GoFurtherCourse;
  goal: { id: string; language: string };
  lessonId: string;
}): Promise<void> {
  if (course?.created) {
    const scope = {
      generalGoal: null,
      language: goal.language,
      ownerId: null,
      targetLanguage: null,
      teamId: null,
    };

    await start(courseOutlineWorkflow, [
      { bands: [{ level: "overview", skills: [] }], courseId: course.courseId, scope },
    ]);
  }

  if (course) {
    await linkGoFurtherCourseStep({ courseId: course.courseId, goalId: goal.id, lessonId });
  }
}

/**
 * A guest's question never makes a course to go further, so the next learner's run finds it from
 * the draft it wrote meanwhile, for everyone after.
 */
async function completeGoFurther({
  goal,
  lessonId,
  writing,
}: {
  goal: WriteContext["goal"];
  lessonId: string;
  writing: ReturnType<typeof writeChecked>;
}): Promise<void> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- This draft only finds a course to go further: the reused explanation already answered the learner.
  const written = await writing.catch(() => null);

  if (!written || written.problems.length > 0) {
    return;
  }

  const course = await findGoFurtherCourseStep({
    language: goal.language,
    provenance: written.provenance,
    title: written.explanation.goFurther.overviewCourse,
  });

  await linkGoFurther({ course, goal, lessonId });
}

async function decline(goalId: string): Promise<Answer> {
  await declineQuestionStep(goalId);
  return { result: { goalId, lessonId: null, status: "declined" } };
}

function getFailureReason(result: ExplainQuestionResult) {
  return result.status === "declined" ? "declined" : "contentValidationFailed";
}

function hasSucceeded(result: ExplainQuestionResult): boolean {
  return result.status === "ready" || result.status === "reused";
}

async function finish(result: ExplainQuestionResult): Promise<void> {
  const succeeded = hasSucceeded(result);

  await explainProgressStep(
    succeeded
      ? {
          entityId: result.lessonId ?? undefined,
          status: "completed",
          step: EXPLANATION_READY_STEP,
        }
      : {
          entityId: result.goalId,
          reason: getFailureReason(result),
          status: "error",
          step: WORKFLOW_ERROR_STEP,
        },
    { last: true },
  );
}

type Answer = { goFurther?: () => Promise<void>; result: ExplainQuestionResult };

type AnswerRun = { platform?: AnalyticsPlatform | null; workflowRunId: string };

/**
 * A question about the learner's own page: written from what the page says and kept private, with
 * no search for anyone's explanation and nothing public made from it, such as a course to go further.
 */
async function answerFromMaterial({
  context,
  goal,
}: {
  context: Omit<WriteContext, "goal" | "ownerId">;
  goal: WriteContext["goal"];
}): Promise<Answer> {
  const [unsafe] = await Promise.all([
    isUnsafeQuestionStep({ goal }),
    waitForMaterialReading({ kind: "sources", sourceIds: goal.sourceIds }),
  ]);

  if (unsafe) {
    return decline(goal.id);
  }

  const ownerId = goal.userId;
  const skill = await startGroundedExplanationStep({ goal });
  const written = await writeChecked({ ...context, goal, ownerId });

  if (written.problems.length > 0) {
    return { result: { goalId: goal.id, lessonId: null, status: "failed" } };
  }

  const saved = await saveAndDraw({ ...context, goal, ownerId, skill, written });

  return { result: { goalId: goal.id, lessonId: saved.lessonId, status: "ready" } };
}

async function writeAnswer({
  goal,
  platform,
  workflowRunId,
}: AnswerRun & { goal: WriteContext["goal"] }): Promise<Answer> {
  const goalId = goal.id;
  const context = { analytics: { distinctId: goal.userId, goalId, platform }, workflowRunId };

  if (goal.sourceIds.length > 0) {
    return answerFromMaterial({ context, goal });
  }

  const [isGeneral, unsafe] = await Promise.all([
    classifyQuestionStep({ goal }),
    isUnsafeQuestionStep({ goal }),
  ]);

  if (unsafe) {
    return decline(goalId);
  }

  const ownerId = isGeneral ? null : goal.userId;

  // Written while the identity search runs: discarding a fast model's draft when an earlier
  // explanation is reused costs less than the wait.
  const writing = writeChecked({ ...context, goal, ownerId });
  // A write that fails before it's awaited would otherwise crash the run as an unhandled rejection.
  // oxlint-disable-next-line zoonk/no-silent-catch -- Its failure is handled where the write is awaited.
  void writing.catch(() => null);

  const skill = await resolveQuestionSkillStep({ ...context, goal, ownerId });

  if (skill.kind === "existing" && skill.existingLessonId) {
    const lessonId = skill.existingLessonId;
    const goFurther = await findExplanationGoFurtherStep(lessonId);

    await linkExplanationToGoalStep({
      ...goFurther,
      goalId,
      skill: { id: skill.skillId, name: goal.question },
    });

    const result = { goalId, lessonId, status: "reused" } as const;

    return goFurther.courseId || goal.isGuest
      ? { result }
      : { goFurther: () => completeGoFurther({ goal, lessonId, writing }), result };
  }

  const written = await writing;

  if (written.problems.length > 0) {
    return { result: { goalId, lessonId: null, status: "failed" } };
  }

  const [saved, course] = await Promise.all([
    saveAndDraw({ ...context, goal, ownerId, skill, written }),
    goal.isGuest
      ? null
      : findGoFurtherCourseStep({
          language: goal.language,
          provenance: written.provenance,
          title: written.explanation.goFurther.overviewCourse,
        }),
  ]);

  await linkGoFurther({ course, goal, lessonId: saved.lessonId });

  return { result: { goalId, lessonId: saved.lessonId, status: "ready" } };
}

async function answer({ goalId, ...run }: AnswerRun & { goalId: string }): Promise<Answer> {
  const goal = await loadExplainGoalStep(goalId);

  if (!goal || goal.answered) {
    return { result: { goalId, lessonId: null, status: goal ? "ready" : "missing" } };
  }

  if (goal.declined) {
    return { result: { goalId, lessonId: null, status: "declined" } };
  }

  return asGoalLearner({
    again: () => answer({ goalId, ...run }),
    goalId,
    run: () => writeAnswer({ goal, ...run }),
    userId: goal.userId,
  });
}

/**
 * The goal is read again: a guest may have made an account while the run wrote, and an explanation
 * can be saved before a later step fails.
 */
async function recordFailure({ goalId, platform, workflowRunId }: AnswerRun & { goalId: string }) {
  const goal = await loadExplainGoalStep(goalId);

  if (goal?.answered) {
    return;
  }

  await Promise.all([
    recordGoalBuildFailureStep({ generationId: workflowRunId, goalId }),
    trackGenerationFailedStep({
      analytics: { distinctId: goal?.userId, goalId, platform },
      contentKind: "explanation",
      task: "explain-question",
    }),
  ]);
}

export function getExplainQuestionToken(goalId: string): string {
  return `explain:${goalId}`;
}

export async function explainQuestionWorkflow({
  goalId,
  platform,
}: {
  goalId: string;
  platform?: AnalyticsPlatform | null;
}): Promise<ExplainQuestionResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  await recordGoalRunStep({ generationId: workflowRunId, goalId });

  const { goFurther, result } = await answer({ goalId, platform, workflowRunId }).catch(
    async (error: unknown) => {
      await Promise.all([
        explainProgressStep(
          {
            entityId: goalId,
            reason: "aiGenerationFailed",
            status: "error",
            step: WORKFLOW_ERROR_STEP,
          },
          { last: true },
        ),
        recordFailure({ goalId, platform, workflowRunId }),
      ]);

      throw error;
    },
  );

  await Promise.all([
    finish(result),
    result.status === "failed" ? recordFailure({ goalId, platform, workflowRunId }) : null,
  ]);

  await setUpPlan({ goalId, tasks: await listPlanSetupTasksStep(goalId) });
  await goFurther?.();

  if (result.status === "missing") {
    throw new ExpectedRunFailureError("The question's goal no longer exists");
  }

  if (result.status === "declined") {
    throw new ExpectedRunFailureError("The question is too harmful to explain");
  }

  if (!hasSucceeded(result)) {
    throw new StreamedRunFailureError(`No explanation: ${result.status}`);
  }

  return result;
}
