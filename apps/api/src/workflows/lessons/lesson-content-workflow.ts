import { type CallWait } from "@zoonk/ai/provider-options";
import { type LessonCurriculum } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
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
import { claimRunToken } from "../_shared/run-token";
import { holdLesson, payLesson } from "../brands/pay-lesson";
import { lessonCheckWorkflow } from "../quality/lesson-check-workflow";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import { type LessonContentResult, getLessonContentHookToken } from "./lesson-content-result";
import { markAndDraw } from "./mark-and-draw";
import { publishLanguageDraft } from "./publish-language-draft";
import { readLessonData } from "./read-lesson-data";
import { readLessonLaws } from "./read-lesson-laws";
import { startLanguageLessonRuns } from "./start-language-lesson-runs";
import { admitLessonContentStep, claimLessonContentStep } from "./steps/claim-lesson-content-step";
import { failLessonContentStep } from "./steps/fail-lesson-content-step";
import { isHeardLessonStep } from "./steps/heard-lesson-steps";
import {
  fixLanguageDraftStep,
  holdBackLanguageDraftStep,
  reviewLanguageDraftStep,
} from "./steps/language-draft-steps";
import { lessonProgressStep } from "./steps/lesson-progress-step";
import { completeLessonContentStep } from "./steps/lesson-ready-steps";
import { readLessonStatusStep } from "./steps/read-lesson-status-step";
import {
  type LanguageDraftStage,
  type LessonWriteOutcome,
  type LessonWriteStage,
  type WriteInput,
  checkLessonContentStep,
  fixLessonContentStep,
  writeLessonContentStep,
} from "./steps/write-lesson-content-step";
import {
  judgeLessonPictureStep,
  planLessonSpecStep,
  saveLessonSpecStep,
} from "./steps/write-lesson-spec-step";
import { drawAndVoice, writeHeardLesson } from "./write-heard-lesson";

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
const MAX_WAITS = 36;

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
  const planned = await deliverCourseContent(planLessonSpecStep({ ...input, workflowRunId }));

  if (planned.status !== "planned") {
    return planned.status;
  }

  const { analytics, pictures } = planned;

  const judged = await Promise.all(
    pictures.map((picture) => judgeLessonPictureStep({ analytics, picture })),
  );

  return deliverCourseContent(saveLessonSpecStep({ judged, planned }));
}

function planWhenFree({ input, workflowRunId }: LessonRun): Promise<LessonSpecOutcome> {
  return repeatUntil({
    done: (outcome) => outcome !== "waiting",
    run: () => planLessonSpec({ input, workflowRunId }),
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

/**
 * A language lesson is reviewed before anyone sees it: its screens point at words and sentences
 * every version shares, so a fix published later would break a lesson a learner has open. The
 * writer's fix is published without another review: a second review mostly disputes the fix, and
 * holding the lesson back over it keeps a good lesson from a learner who's waiting.
 */
async function reviewLanguageDraft({
  input,
  stage,
}: {
  input: WriteInput;
  stage: LanguageDraftStage;
}): Promise<LessonWriteOutcome> {
  const { draft } = stage;
  const problems = await reviewLanguageDraftStep(stage, input.lessonId);

  if (problems.length === 0) {
    return publishLanguageDraft({ draft, input });
  }

  const fix = await fixLanguageDraftStep({ problems, stage });

  if (fix.status === "unfixed") {
    return holdBackLanguageDraftStep({ draft, input, problems });
  }

  return publishLanguageDraft({ draft: fix.status === "fixed" ? fix.draft : draft, input });
}

async function writeLesson(input: WriteInput): Promise<LessonWriteOutcome> {
  const stage = await writeLessonContentStep(input);

  if (stage.status === "drafted") {
    return checkDraft({ input, stage });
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

/** Planned and written in one call, so no plan comes before it. */
function writeHeardUntilPublished({
  input: { analytics, curriculum, lessonId },
  workflowRunId,
}: LessonRun): Promise<LessonWriteOutcome> {
  const input = { analytics, curriculum, lessonId, workflowRunId };

  return repeatUntil<LessonWriteOutcome>({
    done: (outcome) => outcome.status !== "heldBack" || !outcome.redraft,
    run: async (previous) => {
      const claim = previous ? await claimLessonContentStep({ lessonId, workflowRunId }) : null;

      return claim && claim.status !== "claimed"
        ? { redraft: false, status: "heldBack" }
        : writeHeardLesson(input);
    },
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

async function planAndWrite({ input, workflowRunId }: LessonRun): Promise<LessonWriteOutcome> {
  const { analytics, lessonId, remedial, wait } = input;
  const sources = { analytics, lessonId, workflowRunId };

  await waitForMaterialReading({ kind: "lesson", lessonId });

  if (await isHeardLessonStep(lessonId)) {
    return writeHeardUntilPublished({ input, workflowRunId });
  }

  await Promise.all([readLessonLaws(sources), readLessonData({ ...sources, wait })]);
  const spec = await planWhenFree({ input, workflowRunId });

  if (spec !== "ready") {
    await failLessonContentStep({ lessonId, setAside: remedial, workflowRunId });
    return { status: "notWritten" };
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

  return payLesson({ asked, holdId, write: (input) => writeAndPublish({ input, workflowRunId }) });
}

async function openLesson({
  imageScope,
  input: { analytics, lessonId, wait },
  isHeard,
  workflowRunId,
}: LessonRun & { imageScope: ImageScope; isHeard?: boolean }): Promise<boolean> {
  if (isHeard) {
    await drawAndVoice({
      analytics,
      imageAnalytics: { ...analytics, contentScope: imageScope ?? "shared" },
      lessonId,
    });
  } else if (imageScope) {
    await markAndDraw({ analytics, imageScope, lessonId, wait });
  }

  return completeLessonContentStep({ lessonId, workflowRunId });
}

async function writeAndPublish(run: LessonRun): Promise<LessonContentResult> {
  const { analytics, forExam, lessonId } = run.input;
  const outcome = await orEndFailed(run, () => planAndWrite(run));

  if (outcome.status !== "published") {
    return finish({ lessonId, status: outcome.status === "heldBack" ? "heldBack" : "missing" });
  }

  const { check, imageScope, isHeard, isLanguage } = outcome;
  const opened = await orEndFailed(run, () => openLesson({ ...run, imageScope, isHeard }));
  const ready = await finish({ lessonId, status: opened ? "ready" : "missing" });

  if (isLanguage) {
    await startLanguageLessonRuns({ analytics, lessonId });
  }

  if (check && (check.review || check.cite)) {
    await start(lessonCheckWorkflow, [{ analytics, forExam, lessonId, plan: check }]);
  }

  return ready;
}
