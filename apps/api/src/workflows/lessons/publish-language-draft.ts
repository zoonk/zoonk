import { type LanguageLessonDraft } from "@zoonk/core/library/language/write-language-lesson-content";
import { voiceSilentRows } from "../language/voice-silent-audio";
import {
  fixLanguageDraftStep,
  holdBackLanguageDraftStep,
  reviewLanguageDraftStep,
  saveLanguageDraftStep,
  storeLanguageDraftStep,
} from "./steps/language-draft-steps";
import {
  type LanguageDraftStage,
  type LessonWriteOutcome,
  type WriteInput,
} from "./steps/write-lesson-content-step";

/**
 * The lesson appears once its words and sentences are voiced, each on its own: a word no voice
 * could voice stays silent for the sweep, and never holds the lesson back.
 */
async function publishLanguageDraft({
  draft,
  input,
}: {
  draft: LanguageLessonDraft;
  input: WriteInput;
}): Promise<LessonWriteOutcome> {
  const stored = await storeLanguageDraftStep({ draft, input });

  if (stored) {
    await voiceSilentRows({ analytics: input.analytics, items: stored.silent });
  }

  return saveLanguageDraftStep({ input, rows: stored?.rows ?? null });
}

/**
 * A language lesson is reviewed before anyone sees it: its screens point at words and sentences
 * every version shares, so a fix published later would break a lesson a learner has open. The
 * writer's fix is published without another review: a second review mostly disputes the fix, and
 * holding the lesson back over it keeps a good lesson from a learner who's waiting.
 */
export async function reviewLanguageDraft({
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
