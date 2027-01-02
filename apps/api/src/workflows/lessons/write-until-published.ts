import { MAX_LESSON_DRAFTS } from "@zoonk/core/library/generation/held-back-drafts";
import { type HeardLessonInput } from "@zoonk/core/library/lessons/heard/heard-lesson";
import { repeatUntil } from "../_shared/repeat-until";
import { reviewLanguageDraft } from "./publish-language-draft";
import { publishReadingLesson } from "./publish-reading-lesson";
import { claimLessonContentStep } from "./steps/claim-lesson-content-step";
import {
  type LessonWriteOutcome,
  type LessonWriteStage,
  type WriteInput,
  checkLessonContentStep,
  fixLessonContentStep,
  writeLessonContentStep,
} from "./steps/write-lesson-content-step";
import { writeHeardLesson } from "./write-heard-lesson";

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

async function redraft(input: WriteInput): Promise<LessonWriteOutcome> {
  const { lessonId, workflowRunId } = input;
  const claim = await claimLessonContentStep({ lessonId, workflowRunId });

  if (claim.status !== "claimed") {
    return { redraft: false, status: "heldBack" };
  }

  return writeLesson(input);
}

export function writeUntilPublished(input: WriteInput): Promise<LessonWriteOutcome> {
  return repeatUntil<LessonWriteOutcome>({
    done: (outcome) => outcome.status !== "heldBack" || !outcome.redraft,
    run: (previous) => (previous ? redraft(input) : writeLesson(input)),
    times: MAX_LESSON_DRAFTS,
  });
}

/** Planned and written in one call, so no plan comes before it. */
export function writeHeardUntilPublished(input: HeardLessonInput): Promise<LessonWriteOutcome> {
  const { lessonId, workflowRunId } = input;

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
