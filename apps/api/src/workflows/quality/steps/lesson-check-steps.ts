import { type HeldBackDraft } from "@zoonk/core/library/generation/held-back-drafts";
import { type ImageScope } from "@zoonk/core/library/lessons/image-scope";
import { getLessonImageScope } from "@zoonk/core/library/lessons/lesson-write-target";
import { type LessonCheckPlan } from "@zoonk/core/library/lessons/write-lesson-content";
import { citePublishedLesson } from "@zoonk/core/library/quality/cite-published-lesson";
import {
  type PublishedDraftOutcome,
  checkPublishedDraft,
  checkPublishedLesson,
  fixPublishedDraft,
  publishFixedVersion,
  recheckPublishedDraft,
  redraftPublishedLesson,
  stagePublishedDraft,
} from "@zoonk/core/library/quality/published-lesson-check";
import { readPublishedDraft } from "@zoonk/core/library/quality/read-published-draft";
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
export async function readPublishedDraftStep(input: Parameters<typeof readPublishedDraft>[0]) {
  "use step";
  return readPublishedDraft(input);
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
