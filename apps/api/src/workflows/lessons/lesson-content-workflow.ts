import { type CallWait } from "@zoonk/ai/provider-options";
import { type LessonSpecOutcome } from "@zoonk/core/library/curriculum/plan-lesson";
import { LESSON_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { MAX_LESSON_DRAFTS } from "@zoonk/core/library/generation/held-back-drafts";
import { type PlanGenerationManifest } from "@zoonk/core/lookahead/speculative-lessons";
import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { getWorkflowMetadata, sleep } from "workflow";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { trackGenerationFailedStep } from "../_shared/generation-failed-step";
import { repeatUntil } from "../_shared/repeat-until";
import { claimRunToken } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { lessonCheckWorkflow } from "../quality/lesson-check-workflow";
import { waitForMaterialReading } from "../research/wait-for-material-reading";
import { type LessonContentResult, getLessonContentHookToken } from "./lesson-content-result";
import { preparePresentations } from "./lesson-presentation-workflow";
import { markAndDraw } from "./mark-and-draw";
import { publishLanguageDraft } from "./publish-language-draft";
import { readLessonData } from "./read-lesson-data";
import { readLessonLaws } from "./read-lesson-laws";
import { startLanguageLessonRuns } from "./start-language-lesson-runs";
import { admitLessonContentStep, claimLessonContentStep } from "./steps/claim-lesson-content-step";
import { failLessonContentStep } from "./steps/fail-lesson-content-step";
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
import { writeChallengeDraft } from "./write-challenge-draft";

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
  wait?: CallWait;
};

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

async function waitForOwner(lessonId: string) {
  const status = await repeatUntil({
    done: (current) => current !== "generating",
    run: async () => {
      await sleep(WAIT_INTERVAL);
      return readLessonStatusStep(lessonId);
    },
    times: MAX_WAITS,
  });

  return finish({ lessonId, status: status === "ready" ? "ready" : "busy" });
}

async function planLessonSpec({
  input,
  workflowRunId,
}: {
  input: LessonContentInput;
  workflowRunId: string;
}): Promise<LessonSpecOutcome> {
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

function planWhenFree({
  input,
  workflowRunId,
}: {
  input: LessonContentInput;
  workflowRunId: string;
}): Promise<LessonSpecOutcome> {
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

  if (stage.status === "challengeDraft") {
    return writeChallengeDraft({ input, stage });
  }

  if (stage.status === "drafted") {
    return checkDraft({ input, stage });
  }

  return stage.status === "languageDrafted" ? reviewLanguageDraft({ input, stage }) : stage;
}

async function redraft({
  input,
  workflowRunId,
}: {
  input: LessonContentInput;
  workflowRunId: string;
}): Promise<LessonWriteOutcome> {
  const claim = await claimLessonContentStep({ lessonId: input.lessonId, workflowRunId });

  if (claim.status !== "claimed") {
    return { redraft: false, status: "heldBack" };
  }

  return writeLesson({ ...input, workflowRunId });
}

function writeUntilPublished({
  input,
  workflowRunId,
}: {
  input: LessonContentInput;
  workflowRunId: string;
}): Promise<LessonWriteOutcome> {
  return repeatUntil<LessonWriteOutcome>({
    done: (outcome) => outcome.status !== "heldBack" || !outcome.redraft,
    run: (previous) =>
      previous ? redraft({ input, workflowRunId }) : writeLesson({ ...input, workflowRunId }),
    times: MAX_LESSON_DRAFTS,
  });
}

async function planAndWrite({
  input,
  workflowRunId,
}: {
  input: LessonContentInput;
  workflowRunId: string;
}): Promise<LessonWriteOutcome> {
  const claim = { lessonId: input.lessonId, setAside: input.remedial, workflowRunId };

  const failed = { analytics: input.analytics, contentKind: "lesson", task: LESSON_TASK } as const;

  try {
    await waitForMaterialReading({ kind: "lesson", lessonId: input.lessonId });
    const sources = { analytics: input.analytics, lessonId: input.lessonId, workflowRunId };
    await Promise.all([readLessonLaws(sources), readLessonData({ ...sources, wait: input.wait })]);
    const spec = await planWhenFree({ input, workflowRunId });

    if (spec !== "ready") {
      await failLessonContentStep(claim);
      return { status: "notWritten" };
    }

    const outcome = await writeUntilPublished({ input, workflowRunId });

    if (outcome.status === "heldBack") {
      await trackGenerationFailedStep(failed);
    }

    return outcome;
  } catch (error) {
    await Promise.all([
      failLessonContentStep(claim),
      trackGenerationFailedStep(failed),
      lessonProgressStep(
        {
          entityId: input.lessonId,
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

export async function lessonContentWorkflow(
  input: LessonContentInput,
): Promise<LessonContentResult> {
  "use workflow";

  const { lessonId } = input;

  if (
    !(await admitLessonContentStep({
      goalId: input.planGoalId,
      lessonId,
      manifest: input.planManifest,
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

  const claim = await claimLessonContentStep({
    lessonId,
    releaseSetAside: input.releaseSetAside,
    workflowRunId,
  });

  if (claim.status === "missing" || claim.status === "completed") {
    return finish({ lessonId, status: claim.status === "completed" ? "ready" : "missing" });
  }

  if (claim.status === "setAside") {
    return finish({ lessonId, status: "heldBack" });
  }

  if (claim.status === "running") {
    return waitForOwner(lessonId);
  }

  const outcome = await planAndWrite({ input, workflowRunId });

  if (outcome.status !== "published") {
    return finish({ lessonId, status: outcome.status === "heldBack" ? "heldBack" : "missing" });
  }

  try {
    await Promise.all([
      input.planGoalId && !outcome.isLanguage
        ? settle("initialPresentations", [
            preparePresentations({
              goalId: input.planGoalId,
              lessonIds: [lessonId],
              writing: true,
            }),
          ])
        : null,
      outcome.imageScope
        ? markAndDraw({
            analytics: input.analytics,
            imageScope: outcome.imageScope,
            lessonId,
            wait: input.wait,
          })
        : null,
    ]);

    const completed = await completeLessonContentStep({ lessonId, workflowRunId });
    const ready = await finish({ lessonId, status: completed ? "ready" : "missing" });

    if (outcome.isLanguage) {
      await startLanguageLessonRuns({ analytics: input.analytics, lessonId });
    }

    if (
      outcome.check &&
      (outcome.check.review || outcome.check.cite || outcome.check.instruments)
    ) {
      const check = { analytics: input.analytics, forExam: input.forExam, lessonId };
      await start(lessonCheckWorkflow, [{ ...check, plan: outcome.check }]);
    }

    return ready;
  } catch (error) {
    await failLessonContentStep({ lessonId, setAside: input.remedial, workflowRunId });
    throw error;
  }
}
