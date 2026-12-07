import { type LanguageLessonDraft } from "@zoonk/core/library/language/write-language-lesson-content";
import { voiceSilentAudio } from "../language/voice-silent-audio";
import { saveLanguageDraftStep, storeLanguageDraftStep } from "./steps/language-draft-steps";
import { type LessonWriteOutcome, type WriteInput } from "./steps/write-lesson-content-step";

/**
 * The lesson appears once its words and sentences are voiced, each on its own: a word no voice
 * could voice stays silent for the sweep, and never holds the lesson back.
 */
export async function publishLanguageDraft({
  draft,
  input,
}: {
  draft: LanguageLessonDraft;
  input: WriteInput;
}): Promise<LessonWriteOutcome> {
  const stored = await storeLanguageDraftStep({ draft, input });

  if (stored) {
    await Promise.allSettled(
      stored.silent.map((row) =>
        voiceSilentAudio({ ...(input.analytics ? { analytics: input.analytics } : {}), row }),
      ),
    );
  }

  return saveLanguageDraftStep({ input, rows: stored?.rows ?? null });
}
