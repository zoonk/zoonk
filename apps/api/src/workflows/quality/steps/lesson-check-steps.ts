import { type HeldBackDraft } from "@zoonk/core/library/generation/held-back-drafts";
import { type ImageScope } from "@zoonk/core/library/lessons/image-scope";
import { getLessonImageScope } from "@zoonk/core/library/lessons/lesson-write-target";
import { type LessonCheckPlan } from "@zoonk/core/library/lessons/write-lesson-content";
import { citePublishedLesson } from "@zoonk/core/library/quality/cite-published-lesson";
import { readLessonScreen } from "@zoonk/core/library/quality/lesson-cold-read-check";
import { reviewLesson } from "@zoonk/core/library/quality/lesson-quality-gate";
import {
  type InstrumentsOutcome,
  type InstrumentsStage,
  draftPublishedInstruments,
  rewritePublishedInstruments,
  writePublishedInstruments,
} from "@zoonk/core/library/quality/published-instruments";
import {
  type PublishedDraftOutcome,
  checkPublishedDraft,
  checkPublishedLesson,
  fixPublishedDraft,
  preparePublishedReview,
  publishFixedVersion,
  recheckPublishedDraft,
  redraftPublishedLesson,
  stagePublishedDraft,
} from "@zoonk/core/library/quality/published-lesson-check";
import { setAsidePublishedLesson } from "@zoonk/core/library/quality/set-aside-published-lesson";
import { type ContentAnalytics } from "../../_shared/content-analytics";

type CheckStepInput = {
  analytics?: ContentAnalytics;
  forExam?: boolean;
  lessonId: string;
  workflowRunId: string;
};

export async function checkPublishedLessonStep(
  input: CheckStepInput & { plan: LessonCheckPlan },
): Promise<PublishedDraftOutcome> {
  "use step";

  return checkPublishedLesson(input);
}

export async function redraftPublishedLessonStep(
  input: CheckStepInput & { heldBackDrafts: HeldBackDraft[]; version: number },
): Promise<PublishedDraftOutcome> {
  "use step";

  return redraftPublishedLesson(input);
}

export async function citePublishedLessonStep(
  input: CheckStepInput & { plan: Pick<LessonCheckPlan, "lesson" | "version"> },
): Promise<number> {
  "use step";

  return citePublishedLesson(input);
}

export async function setAsidePublishedLessonStep(
  input: Parameters<typeof setAsidePublishedLesson>[0],
): Promise<boolean> {
  "use step";

  return setAsidePublishedLesson(input);
}

export async function publishFixedVersionStep(input: {
  lessonId: string;
  version: number;
}): Promise<boolean> {
  "use step";

  return publishFixedVersion(input);
}

export async function readLessonImageScopeStep(lessonId: string): Promise<ImageScope> {
  "use step";

  return getLessonImageScope(lessonId);
}

export async function fixPublishedDraftStep(input: Parameters<typeof fixPublishedDraft>[0]) {
  "use step";
  return fixPublishedDraft(input);
}
export async function checkPublishedDraftStep(input: Parameters<typeof checkPublishedDraft>[0]) {
  "use step";
  return checkPublishedDraft(input);
}
export async function stagePublishedDraftStep(input: Parameters<typeof stagePublishedDraft>[0]) {
  "use step";
  return stagePublishedDraft(input);
}

export async function recheckPublishedDraftStep(
  input: Parameters<typeof recheckPublishedDraft>[0],
) {
  "use step";
  return recheckPublishedDraft(input);
}

export async function writePublishedInstrumentsStep(
  input: CheckStepInput & { plan: LessonCheckPlan },
): Promise<InstrumentsOutcome> {
  "use step";
  return writePublishedInstruments(input);
}

export async function rewritePublishedInstrumentsStep(
  stage: InstrumentsStage,
): Promise<InstrumentsOutcome> {
  "use step";
  return rewritePublishedInstruments(stage);
}

export async function draftPublishedInstrumentsStep(
  stage: InstrumentsStage,
): Promise<PublishedDraftOutcome> {
  "use step";
  return draftPublishedInstruments(stage);
}

export async function preparePublishedReviewStep(
  input: Parameters<typeof preparePublishedReview>[0],
) {
  "use step";
  return preparePublishedReview(input);
}

export async function reviewLessonStep(input: Parameters<typeof reviewLesson>[0]) {
  "use step";
  return reviewLesson(input);
}

export async function readLessonScreenStep(input: Parameters<typeof readLessonScreen>[0]) {
  "use step";
  return readLessonScreen(input);
}
