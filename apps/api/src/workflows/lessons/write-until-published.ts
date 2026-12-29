import { MAX_LESSON_DRAFTS } from "@zoonk/core/library/generation/held-back-drafts";
import { type HeardLessonInput } from "@zoonk/core/library/lessons/heard/heard-lesson";
import { repeatUntil } from "../_shared/repeat-until";
import { publishLanguageDraft } from "./publish-language-draft";
import { claimLessonContentStep } from "./steps/claim-lesson-content-step";
import {
  fixLanguageDraftStep,
  holdBackLanguageDraftStep,
  reviewLanguageDraftStep,
} from "./steps/language-draft-steps";
import {
  type LanguageDraftStage,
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

/** A draft that was held back starts over, while the lesson is still this run's to write. */
export function redraftUntilPublished({
  lessonId,
  workflowRunId,
  write,
}: {
  lessonId: string;
  workflowRunId: string;
  write: () => Promise<LessonWriteOutcome>;
}): Promise<LessonWriteOutcome> {
  return repeatUntil<LessonWriteOutcome>({
    done: (outcome) => outcome.status !== "heldBack" || !outcome.redraft,
    run: async (previous) => {
      const claim = previous ? await claimLessonContentStep({ lessonId, workflowRunId }) : null;

      return claim && claim.status !== "claimed" ? { redraft: false, status: "heldBack" } : write();
    },
    times: MAX_LESSON_DRAFTS,
  });
}

/** Planned and written in one call, so no plan comes before it. */
export function writeHeardUntilPublished(input: HeardLessonInput): Promise<LessonWriteOutcome> {
  return redraftUntilPublished({ ...input, write: () => writeHeardLesson(input) });
}
