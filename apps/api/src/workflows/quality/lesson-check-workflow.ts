import {
  type HeldBackDraft,
  MAX_LESSON_DRAFTS,
} from "@zoonk/core/library/generation/held-back-drafts";
import { type LessonCheckPlan } from "@zoonk/core/library/lessons/write-lesson-content";
import {
  type PublishedDraftOutcome,
  type PublishedLessonOutcome,
} from "@zoonk/core/library/quality/published-lesson-check";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import { startOnce } from "../_shared/run-token";
import { getLessonClipsToken, lessonClipsWorkflow } from "../lessons/lesson-clips-workflow";
import { markAndDraw } from "../lessons/mark-and-draw";
import {
  checkPublishedDraftStep,
  checkPublishedLessonStep,
  citePublishedLessonStep,
  draftPublishedInstrumentsStep,
  fixPublishedDraftStep,
  preparePublishedReviewStep,
  publishFixedVersionStep,
  readLessonImageScopeStep,
  readLessonScreenStep,
  recheckPublishedDraftStep,
  redraftPublishedLessonStep,
  reviewLessonStep,
  rewritePublishedInstrumentsStep,
  setAsidePublishedLessonStep,
  stagePublishedDraftStep,
  writePublishedInstrumentsStep,
} from "./steps/lesson-check-steps";

export type LessonCheckInput = {
  analytics?: ContentAnalytics;
  forExam?: boolean;
  lessonId: string;
  plan: LessonCheckPlan;
};

type LessonCheckStatus = PublishedLessonOutcome["status"] | "setAside";

export type LessonCheckResult = { cited: number; status: LessonCheckStatus };

type CheckContext = Omit<LessonCheckInput, "plan"> & { workflowRunId: string };

type Redraft = { drafts: HeldBackDraft[]; outcome: PublishedLessonOutcome };

async function reviewDraft(input: Parameters<typeof preparePublishedReviewStep>[0]) {
  const plan = await preparePublishedReviewStep(input);

  if (!plan) {
    return null;
  }

  const [reviewer, reads] = await Promise.all([
    reviewLessonStep(plan.reviewer),
    Promise.all(plan.reads.map((read) => readLessonScreenStep(read))),
  ]);

  return { code: plan.code, reads, reviewer };
}

async function checkDraft(outcome: PublishedDraftOutcome) {
  if (outcome.status !== "drafted") {
    return outcome;
  }

  const { state } = outcome;
  const review = await reviewDraft({ fixed: false, state });
  return review ? checkPublishedDraftStep({ review, state }) : { status: "replaced" as const };
}

async function finishDraft(outcome: PublishedDraftOutcome): Promise<PublishedLessonOutcome> {
  const checked = await checkDraft(outcome);

  if (checked.status === "checked") {
    return stagePublishedDraftStep(checked);
  }

  if (checked.status !== "needsFix") {
    return checked;
  }

  const fixed = await fixPublishedDraftStep({ first: checked.first, state: checked.state });

  if (fixed.status === "passed") {
    return fixed;
  }

  const review = fixed.before ? await reviewDraft({ fixed: true, state: fixed.state }) : null;

  const rechecked = await recheckPublishedDraftStep({
    before: fixed.before,
    flaggedScreens: fixed.flaggedScreens,
    review,
    state: fixed.state,
  });

  return rechecked.status === "checked" ? stagePublishedDraftStep(rechecked) : rechecked;
}

async function redraft({
  context,
  drafts,
  version,
}: {
  context: CheckContext;
  drafts: HeldBackDraft[];
  version: number;
}): Promise<Redraft> {
  const outcome = await finishDraft(
    await redraftPublishedLessonStep({ ...context, heldBackDrafts: drafts, version }),
  );

  return { drafts: outcome.status === "heldBack" ? [...drafts, outcome.draft] : drafts, outcome };
}

function redraftUntilPublished({
  context,
  first,
  version,
}: {
  context: CheckContext;
  first: HeldBackDraft;
  version: number;
}): Promise<Redraft> {
  return repeatUntil<Redraft>({
    done: ({ outcome }) => outcome.status !== "heldBack",
    run: (previous) => redraft({ context, drafts: previous?.drafts ?? [first], version }),
    times: MAX_LESSON_DRAFTS - 1,
  });
}

async function settlePublishedLesson({
  context,
  outcome,
  version,
}: {
  context: CheckContext;
  outcome: PublishedLessonOutcome;
  version: number;
}): Promise<LessonCheckStatus> {
  const redrafted =
    outcome.status === "heldBack"
      ? await redraftUntilPublished({ context, first: outcome.draft, version })
      : null;

  const settled = redrafted?.outcome ?? outcome;

  if (settled.status === "republished") {
    const { analytics, lessonId } = context;
    await startOnce(lessonClipsWorkflow, [{ analytics, lessonId }], getLessonClipsToken(lessonId));
    const imageScope = await readLessonImageScopeStep(lessonId);

    if (imageScope) {
      await markAndDraw({ analytics, imageScope, lessonId, savedAt: settled.savedAt });
    }

    await publishFixedVersionStep({ lessonId, version: settled.version });
  }

  if (settled.status === "heldBack" && outcome.status === "heldBack" && redrafted) {
    const heldBackDrafts = redrafted.drafts.map(({ heldBackAt, model, problems, runId }) => ({
      heldBackAt,
      model,
      problems,
      runId,
    }));

    await setAsidePublishedLessonStep({
      heldBackDrafts,
      lessonId: context.lessonId,
      repairBase: outcome.draft.repairBase,
      version,
    });

    return "setAside";
  }

  return settled.status;
}

/**
 * The reading lesson published without the screens a template runs. They're written and proved
 * here, then reviewed with the lesson as a whole; a version that can't pass leaves them out.
 */
async function addInstruments({
  context,
  plan,
}: {
  context: CheckContext;
  plan: LessonCheckPlan;
}): Promise<PublishedLessonOutcome | null> {
  const written = await writePublishedInstrumentsStep({ ...context, plan });

  if (written.status !== "written") {
    return written.status === "replaced" ? { status: "replaced" } : null;
  }

  const proved =
    written.failed.length > 0 ? await rewritePublishedInstrumentsStep(written) : written;

  if (proved.status !== "written") {
    return proved.status === "replaced" ? { status: "replaced" } : null;
  }

  const outcome = await finishDraft(await draftPublishedInstrumentsStep(proved));

  return outcome.status === "passed" || outcome.status === "heldBack" ? null : outcome;
}

async function checkAndSettle({
  context,
  plan,
}: {
  context: CheckContext;
  plan: LessonCheckPlan;
}): Promise<LessonCheckStatus> {
  const instrumented = plan.instruments ? await addInstruments({ context, plan }) : null;

  if (instrumented) {
    return settlePublishedLesson({ context, outcome: instrumented, version: plan.version });
  }

  const outcome: PublishedLessonOutcome = plan.review
    ? await finishDraft(await checkPublishedLessonStep({ ...context, plan }))
    : { status: "passed" };

  return settlePublishedLesson({ context, outcome, version: plan.version });
}

export async function lessonCheckWorkflow({
  plan,
  ...input
}: LessonCheckInput): Promise<LessonCheckResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const context: CheckContext = { ...input, workflowRunId };

  // Citations are extra: the version goes without them once their step gives up, and a fix
  // doesn't wait for them before its marks and pictures start.
  const [cited, status] = await Promise.all([
    // oxlint-disable-next-line zoonk/no-silent-catch -- Citations are optional: the version goes without them.
    plan.cite ? citePublishedLessonStep({ ...context, plan }).catch(() => 0) : 0,
    checkAndSettle({ context, plan }),
  ]);

  return { cited, status };
}
