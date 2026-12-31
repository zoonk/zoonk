import { type CallWait } from "@zoonk/ai/provider-options";
import { type LessonCurriculum } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { type LessonSpecOutcome } from "@zoonk/core/library/curriculum/plan-lesson";
import { LESSON_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { type ImageScope } from "@zoonk/core/library/lessons/image-scope";
import { type PlanGenerationManifest } from "@zoonk/core/lookahead/speculative-lessons";
import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { getWorkflowMetadata, sleep } from "workflow";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { repeatUntil } from "../_shared/repeat-until";
import { claimRunToken, startOnce } from "../_shared/run-token";
import { holdLesson, payLesson } from "../brands/pay-lesson";
import { lessonCheckWorkflow } from "../quality/lesson-check-workflow";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import { waitForLessonBefore, writeLessonAfter } from "./chapter-order";
import { drawAndWriteLesson } from "./draw-lesson";
import { type LessonContentResult, getLessonContentHookToken } from "./lesson-content-result";
import { startGoalCovers } from "./lesson-covers-workflow";
import { drawMarkedLesson, markAndDraw } from "./mark-and-draw";
import { readLessonData } from "./read-lesson-data";
import { readLessonLaws } from "./read-lesson-laws";
import { startLanguageLessonRuns } from "./start-language-lesson-runs";
import { loadBriefedRunStep } from "./steps/briefed-lesson-steps";
import { admitLessonContentStep, claimLessonContentStep } from "./steps/claim-lesson-content-step";
import { failLessonContentStep } from "./steps/fail-lesson-content-step";
import { isHeardLessonStep } from "./steps/heard-lesson-steps";
import { lessonProgressStep } from "./steps/lesson-progress-step";
import { completeLessonContentStep } from "./steps/lesson-ready-steps";
import { readLessonStatusStep } from "./steps/read-lesson-status-step";
import { type LessonWriteOutcome } from "./steps/write-lesson-content-step";
import {
  judgeLessonPictureStep,
  planLessonScreensStep,
  planLessonSpecStep,
  saveLessonSpecStep,
} from "./steps/write-lesson-spec-step";
import { drawAndVoice } from "./write-heard-lesson";
import { writeToolLesson } from "./write-tool-lesson";
import { writeHeardUntilPublished, writeUntilPublished } from "./write-until-published";

export type LessonContentInput = {
  /** What a school's official curriculum expects of the lesson; its plan keeps it. */
  curriculum?: LessonCurriculum;
  lessonId: string;
  /** Only for a plan's lesson: cost attribution alone goes in `analytics`. */
  planGoalId?: string;
  planManifest?: PlanGenerationManifest | null;
  analytics?: ContentAnalytics;
  forExam?: boolean;
  remedial?: boolean;
  /** Set by a staff approval to write a set-aside lesson again: the run releases it first. */
  releaseSetAside?: boolean;
  /** What a company set aside to have its own lesson written again. */
  upkeepHoldId?: string;
  wait?: CallWait;
};

type LessonRun = { input: LessonContentInput; workflowRunId: string };

const LESSON_TASK = "lesson-content";

const WAIT_INTERVAL = "5s";
/** Room for a drawn lesson, the slowest kind, to start over once. */
const MAX_WAITS = 90;

async function finish({ lessonId, status }: LessonContentResult): Promise<LessonContentResult> {
  await lessonProgressStep(
    status === "ready"
      ? { entityId: lessonId, status: "completed", step: LESSON_READY_STEP }
      : {
          entityId: lessonId,
          reason: "contentValidationFailed",
          status: "error",
          step: WORKFLOW_ERROR_STEP,
        },
    { last: true },
  );

  return { lessonId, status };
}

function waitForOwner(lessonId: string) {
  return repeatUntil({
    done: (current) => current !== "generating",
    run: async () => {
      await sleep(WAIT_INTERVAL);
      return readLessonStatusStep(lessonId);
    },
    times: MAX_WAITS,
  });
}

async function planLessonSpec({ input, workflowRunId }: LessonRun): Promise<LessonSpecOutcome> {
  const started = await deliverCourseContent(planLessonSpecStep({ ...input, workflowRunId }));

  const planned =
    started.status === "needsScreens"
      ? await deliverCourseContent(planLessonScreensStep({ ...input, workflowRunId }))
      : started;

  if (planned.status !== "planned") {
    return planned.status;
  }

  const { analytics, pictures } = planned;

  const judged = await Promise.all(
    pictures.map((picture) => judgeLessonPictureStep({ analytics, picture })),
  );

  return deliverCourseContent(saveLessonSpecStep({ judged, planned }));
}

function planWhenFree(run: LessonRun): Promise<LessonSpecOutcome> {
  return repeatUntil({
    done: (outcome) => outcome !== "waiting",
    run: () => planLessonSpec(run),
    times: MAX_WAITS,
    wait: () => sleep(WAIT_INTERVAL),
  });
}

/** Whoever follows the run hears of a failure at once. Only for work before the lesson's ready event. */
async function orEndFailed<T>(
  { input, workflowRunId }: LessonRun,
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { analytics, lessonId, remedial } = input;

    await Promise.all([
      failLessonContentStep({ lessonId, setAside: remedial, workflowRunId }),
      trackGenerationFailedStep({ analytics, contentKind: "lesson", task: LESSON_TASK }),
      lessonProgressStep(
        {
          entityId: lessonId,
          reason: "aiGenerationFailed",
          status: "error",
          step: WORKFLOW_ERROR_STEP,
        },
        { last: true },
      ),
    ]);

    throw error;
  }
}

/** Null for a lesson that's planned screen by screen. A drawing that fails leaves the same brief to a tool. */
async function writeFromBrief({
  input,
  workflowRunId,
}: LessonRun): Promise<LessonWriteOutcome | null> {
  const writeInput = { ...input, workflowRunId };
  const run = await loadBriefedRunStep(writeInput);

  if (!run) {
    return null;
  }

  const making = { input: writeInput, run };

  const drawn = run.writing.brief.made === "drawing" ? await drawAndWriteLesson(making) : null;
  return drawn ?? writeToolLesson(making);
}

function orderIn(input: LessonContentInput) {
  return {
    input,
    startLesson: (lesson: Pick<LessonContentInput, "lessonId" | "wait">) =>
      startOnce(
        lessonContentWorkflow,
        [{ analytics: input.analytics, ...lesson }],
        getLessonContentHookToken(lesson.lessonId),
      ),
  };
}

async function planAndWrite({ input, workflowRunId }: LessonRun): Promise<LessonWriteOutcome> {
  const { analytics, lessonId, remedial, wait } = input;
  const sources = { analytics, lessonId, workflowRunId };

  await waitForLessonBefore(orderIn(input));
  await waitForMaterialReading({ kind: "lesson", lessonId });

  if (await isHeardLessonStep(lessonId)) {
    const { curriculum } = input;
    return writeHeardUntilPublished({ analytics, curriculum, lessonId, workflowRunId });
  }

  await Promise.all([readLessonLaws(sources), readLessonData({ ...sources, wait })]);
  const spec = await planWhenFree({ input, workflowRunId });

  if (spec !== "ready") {
    await failLessonContentStep({ lessonId, setAside: remedial, workflowRunId });
    return { status: "notWritten" };
  }

  const outcome =
    (await writeFromBrief({ input, workflowRunId })) ??
    (await writeUntilPublished({ ...input, workflowRunId }));

  if (outcome.status === "heldBack") {
    await trackGenerationFailedStep({ analytics, contentKind: "lesson", task: LESSON_TASK });
  }

  return outcome;
}

export async function lessonContentWorkflow(
  asked: LessonContentInput,
): Promise<LessonContentResult> {
  "use workflow";

  const { lessonId } = asked;

  if (
    !(await admitLessonContentStep({
      goalId: asked.planGoalId,
      lessonId,
      manifest: asked.planManifest,
    }))
  ) {
    return { lessonId, status: "missing" };
  }

  const { workflowRunId } = getWorkflowMetadata();
  const { conflict } = await claimRunToken(getLessonContentHookToken(lessonId));

  // Only a plan's run meets a holder here, and nothing follows its stream.
  if (conflict) {
    return { lessonId, status: "busy" };
  }

  const run = { input: asked, workflowRunId };

  const claim = await orEndFailed(run, () =>
    claimLessonContentStep({ lessonId, releaseSetAside: asked.releaseSetAside, workflowRunId }),
  );

  if (claim.status === "missing" || claim.status === "completed") {
    return finish({ lessonId, status: claim.status === "completed" ? "ready" : "missing" });
  }

  if (claim.status === "setAside") {
    return finish({ lessonId, status: "heldBack" });
  }

  if (claim.status === "running") {
    const status = await orEndFailed(run, () => waitForOwner(lessonId));
    return finish({ lessonId, status: status === "ready" ? "ready" : "busy" });
  }

  const holdId = await orEndFailed(run, () => holdLesson(asked));

  return payLesson({ asked, holdId, write: (input) => writeAndPublish({ input, workflowRunId }) });
}

async function openLesson({
  imageScope,
  input: { analytics, lessonId, wait },
  isHeard,
  isMarked,
  workflowRunId,
}: LessonRun & { imageScope: ImageScope; isHeard?: boolean; isMarked?: true }): Promise<boolean> {
  if (isHeard) {
    await drawAndVoice({
      analytics,
      imageAnalytics: { ...analytics, contentScope: imageScope ?? "shared" },
      lessonId,
    });
  } else if (imageScope) {
    await (isMarked ? drawMarkedLesson : markAndDraw)({ analytics, imageScope, lessonId, wait });
  }

  return completeLessonContentStep({ lessonId, workflowRunId });
}

/** Planning it can split it into several lessons or rename it, whether its writing then ends well. */
async function writeAndPublish(run: LessonRun): Promise<LessonContentResult> {
  const { analytics, planGoalId } = run.input;

  try {
    return await publishLesson(run);
  } finally {
    if (planGoalId) {
      await startGoalCovers({ goalId: planGoalId, platform: analytics?.platform });
    }
  }
}

async function publishLesson(run: LessonRun): Promise<LessonContentResult> {
  const { analytics, forExam, lessonId } = run.input;
  const outcome = await orEndFailed(run, () => planAndWrite(run));

  if (outcome.status !== "published") {
    return finish({ lessonId, status: outcome.status === "heldBack" ? "heldBack" : "missing" });
  }

  const { check, imageScope, isHeard, isLanguage, isMarked } = outcome;

  const opened = await orEndFailed(run, () =>
    openLesson({ ...run, imageScope, isHeard, isMarked }),
  );

  const ready = await finish({ lessonId, status: opened ? "ready" : "missing" });

  if (isLanguage) {
    await startLanguageLessonRuns({ analytics, lessonId });
    await writeLessonAfter(orderIn(run.input));
  }

  if (check && (check.review || check.cite)) {
    await start(lessonCheckWorkflow, [{ analytics, forExam, lessonId, plan: check }]);
  }

  return ready;
}
