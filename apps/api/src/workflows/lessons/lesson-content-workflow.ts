import { type CallWait } from "@zoonk/ai/provider-options";
import { type LessonSpecOutcome } from "@zoonk/core/library/curriculum/plan-lesson";
import { LESSON_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { MAX_LESSON_DRAFTS } from "@zoonk/core/library/generation/held-back-drafts";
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
import { type LessonPayer, holdLesson, payLesson } from "../brands/pay-lesson";
import { lessonCheckWorkflow } from "../quality/lesson-check-workflow";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import { waitForLessonBefore, writeLessonAfter } from "./chapter-order";
import { type LessonContentResult, getLessonContentHookToken } from "./lesson-content-result";
import { startGoalCovers } from "./lesson-covers-workflow";
import { drawMarkedLesson, markAndDraw } from "./mark-and-draw";
import { reviewLanguageDraft } from "./publish-language-draft";
import { publishReadingLesson } from "./publish-reading-lesson";
import { readLessonData } from "./read-lesson-data";
import { readLessonLaws } from "./read-lesson-laws";
import { startLanguageLessonRuns } from "./start-language-lesson-runs";
import { admitLessonContentStep, claimLessonContentStep } from "./steps/claim-lesson-content-step";
import { failLessonContentStep } from "./steps/fail-lesson-content-step";
import { lessonProgressStep } from "./steps/lesson-progress-step";
import { completeLessonContentStep } from "./steps/lesson-ready-steps";
import { readLessonStatusStep } from "./steps/read-lesson-status-step";
import { isTranslationStep } from "./steps/translate-lesson-steps";
import {
  type LessonWriteOutcome,
  type LessonWriteStage,
  type WriteInput,
  checkLessonContentStep,
  fixLessonContentStep,
  writeLessonContentStep,
} from "./steps/write-lesson-content-step";
import {
  judgeLessonPictureStep,
  planLessonScreensStep,
  planLessonSpecStep,
  saveLessonSpecStep,
} from "./steps/write-lesson-spec-step";
import { translateTwin } from "./translate-lesson";
import { writeFromBrief } from "./write-from-brief";

export type LessonContentInput = {
  lessonId: string;
  /** Only for a plan's lesson: cost attribution alone goes in `analytics`. */
  planGoalId?: string;
  planManifest?: PlanGenerationManifest | null;
  analytics?: ContentAnalytics;
  forExam?: boolean;
  remedial?: boolean;
  /** Set by a staff approval to write a set-aside lesson again: the run releases it first. */
  releaseSetAside?: boolean;
  /** Named by whoever asked, so nobody works it out from a goal. */
  payer?: LessonPayer;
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

async function checkDraft({
  input,
  stage,
}: {
  input: WriteInput;
  stage: Extract<LessonWriteStage, { status: "drafted" }>;
}): Promise<LessonWriteOutcome> {
  const checked = await checkLessonContentStep({
    draft: stage.draft,
    imageScope: stage.imageScope,
    input,
  });

  return checked.status === "needsFix"
    ? checkDraft({ input, stage: { ...stage, draft: await fixLessonContentStep(checked) } })
    : checked;
}

async function writeLesson(input: WriteInput): Promise<LessonWriteOutcome> {
  const stage = await writeLessonContentStep(input);

  if (stage.status === "drafted") {
    return checkDraft({ input, stage });
  }

  if (stage.status === "readingDrafted") {
    return publishReadingLesson({ input, stage });
  }

  return stage.status === "languageDrafted" ? reviewLanguageDraft({ input, stage }) : stage;
}

async function redraft({ input, workflowRunId }: LessonRun): Promise<LessonWriteOutcome> {
  const claim = await claimLessonContentStep({ lessonId: input.lessonId, workflowRunId });

  if (claim.status !== "claimed") {
    return { redraft: false, status: "heldBack" };
  }

  return writeLesson({ ...input, workflowRunId });
}

function writeUntilPublished({ input, workflowRunId }: LessonRun): Promise<LessonWriteOutcome> {
  return repeatUntil<LessonWriteOutcome>({
    done: (outcome) => outcome.status !== "heldBack" || !outcome.redraft,
    run: (previous) =>
      previous ? redraft({ input, workflowRunId }) : writeLesson({ ...input, workflowRunId }),
    times: MAX_LESSON_DRAFTS,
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
  const isTranslation = await isTranslationStep(lessonId);

  // It says what the first one says, so it looks nothing up.
  if (!isTranslation) {
    await Promise.all([readLessonLaws(sources), readLessonData({ ...sources, wait })]);
  }

  const spec = await planWhenFree({ input, workflowRunId });

  if (spec !== "ready") {
    await failLessonContentStep({ lessonId, setAside: remedial, workflowRunId });
    return { status: "notWritten" };
  }

  if (isTranslation) {
    return translateTwin({ ...input, workflowRunId });
  }

  const briefed = await writeFromBrief({ ...input, workflowRunId });

  if (briefed) {
    return briefed;
  }

  const outcome = await writeUntilPublished({ input, workflowRunId });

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

  return payLesson({
    asked,
    holdId,
    write: (input, onMade) => writeAndPublish({ input, onMade, workflowRunId }),
  });
}

async function openLesson({
  imageScope,
  input: { analytics, lessonId, wait },
  isMarked,
  workflowRunId,
}: LessonRun & { imageScope: ImageScope; isMarked?: true }): Promise<boolean> {
  if (imageScope) {
    await (isMarked ? drawMarkedLesson : markAndDraw)({ analytics, imageScope, lessonId, wait });
  }

  return completeLessonContentStep({ holdId: analytics?.holdId, lessonId, workflowRunId });
}

type PaidRun = LessonRun & { onMade: (runIds?: readonly string[]) => void };

/** Planning it can split it into several lessons or rename it, whether its writing then ends well. */
async function writeAndPublish(run: PaidRun): Promise<LessonContentResult> {
  const { analytics, planGoalId } = run.input;

  try {
    return await publishLesson(run);
  } finally {
    if (planGoalId) {
      await startGoalCovers({ goalId: planGoalId, platform: analytics?.platform });
    }
  }
}

async function publishLesson({ onMade, ...run }: PaidRun): Promise<LessonContentResult> {
  const { analytics, forExam, lessonId } = run.input;
  const outcome = await orEndFailed(run, () => planAndWrite(run));

  if (outcome.status !== "published") {
    return finish({ lessonId, status: outcome.status === "heldBack" ? "heldBack" : "missing" });
  }

  const { check, imageScope, isLanguage, isMarked } = outcome;
  const opened = await orEndFailed(run, () => openLesson({ ...run, imageScope, isMarked }));

  if (opened) {
    onMade();
  }

  const ready = await finish({ lessonId, status: opened ? "ready" : "missing" });

  const spoken = isLanguage ? await startLanguageLessonRuns({ analytics, lessonId }) : [];

  if (isLanguage) {
    await writeLessonAfter(orderIn(run.input));
  }

  const checking =
    check && (check.review || check.cite)
      ? [await start(lessonCheckWorkflow, [{ analytics, forExam, lessonId, plan: check }])]
      : [];

  if (opened) {
    onMade([...spoken, ...checking.map(({ runId }) => runId)]);
  }

  return ready;
}
