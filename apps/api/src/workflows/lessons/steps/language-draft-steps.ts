import { createStepStream } from "@/workflows/_shared/stream-status";
import {
  canRedraftLesson,
  getLessonGenerationState,
  isLessonSavedByRun,
} from "@zoonk/core/library/generation/lesson-generation-state";
import {
  type LanguageLessonFix,
  type LessonProblem,
  fixLanguageLessonDraft,
  holdBackLanguageLessonDraft,
  reviewLanguageLessonDraft,
} from "@zoonk/core/library/language/review-language-lesson";
import { type SilentRow } from "@zoonk/core/library/language/silent-audio";
import {
  type LanguageLessonDraft,
  type LanguageLessonRows,
  publishLanguageLessonRows,
  storeLanguageLessonDraft,
} from "@zoonk/core/library/language/write-language-lesson-content";
import { type LessonStreamStep } from "./lesson-progress-step";
import {
  type LanguageDraftStage,
  type LessonWriteOutcome,
  type WriteInput,
} from "./write-lesson-content-step";

const PUBLISHED: LessonWriteOutcome = {
  check: null,
  imageScope: null,
  owesSentenceOrders: true,
  status: "published",
};

function toReviewContext({ analytics, draft, serviceTier }: LanguageDraftStage) {
  return { analytics, draft, serviceTier };
}

export async function reviewLanguageDraftStep(
  stage: LanguageDraftStage,
  lessonId?: string,
): Promise<LessonProblem[]> {
  "use step";

  return reviewLanguageLessonDraft({ ...toReviewContext(stage), lessonId });
}

export async function fixLanguageDraftStep({
  problems,
  stage,
}: {
  problems: LessonProblem[];
  stage: LanguageDraftStage;
}): Promise<LanguageLessonFix> {
  "use step";

  return fixLanguageLessonDraft({ ...toReviewContext(stage), problems, speed: stage.speed });
}

/**
 * Saves the draft's shared words and sentences once, before their audio is voiced. Null when this
 * run already saved the lesson: the runtime runs a step's body again when its result was lost.
 */
export async function storeLanguageDraftStep({
  draft,
  input,
}: {
  draft: LanguageLessonDraft;
  input: WriteInput;
}): Promise<{ rows: LanguageLessonRows; silent: SilentRow[] } | null> {
  "use step";

  if (await isLessonSavedByRun(input)) {
    return null;
  }

  return storeLanguageLessonDraft({ draft, lessonId: input.lessonId });
}

/** Saves the lesson's version once its audio is voiced. */
export async function saveLanguageDraftStep({
  input,
  rows,
}: {
  input: WriteInput;
  rows: LanguageLessonRows | null;
}): Promise<LessonWriteOutcome> {
  "use step";

  // The runtime runs a step's body again when its result was lost after the body ended.
  if (await isLessonSavedByRun(input)) {
    return PUBLISHED;
  }

  const { lessonId, workflowRunId } = input;
  const saved = rows ? await publishLanguageLessonRows({ rows, workflowRunId }) : false;
  await using stream = createStepStream<LessonStreamStep>();
  await stream.status({ entityId: lessonId, status: "completed", step: "writeLesson" });
  return saved ? PUBLISHED : { status: "notWritten" };
}

export async function holdBackLanguageDraftStep({
  draft,
  input,
  problems,
}: {
  draft: LanguageLessonDraft;
  input: WriteInput;
  problems: LessonProblem[];
}): Promise<LessonWriteOutcome> {
  "use step";

  const { lessonId, workflowRunId } = input;
  await holdBackLanguageLessonDraft({ draft, lessonId, problems, workflowRunId });
  const state = await getLessonGenerationState(lessonId);
  return { redraft: canRedraftLesson(state), status: "heldBack" };
}
