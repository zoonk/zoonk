import { start } from "workflow/api";
import {
  discardUnsavedReadingClipsStep,
  failReadingLessonStep,
  saveReadingLessonStep,
} from "../language/steps/reading-lesson-steps";
import { voiceReadingClips } from "../language/voice-reading-clips";
import { readingReviewWorkflow } from "../quality/reading-review-workflow";
import {
  type LessonWriteOutcome,
  type ReadingDraftStage,
  type WriteInput,
} from "./steps/write-lesson-content-step";

/**
 * Voices and publishes a written reading lesson, then has it reviewed: a real error found then is
 * fixed for the learners after its first. A clip or the save that fails for good frees the lesson,
 * so another run writes it.
 */
export async function publishReadingLesson({
  input: { lessonId, workflowRunId },
  stage: { analytics, written },
}: {
  input: WriteInput;
  stage: ReadingDraftStage;
}): Promise<LessonWriteOutcome> {
  const { clips, lesson, provenance, reading, targetLanguage, words } = written;
  let audioUrls: Record<string, string> = {};
  let version: number | null = null;

  try {
    audioUrls = await voiceReadingClips({ analytics, clips, targetLanguage });

    version = await saveReadingLessonStep({
      audioUrls,
      lesson,
      lessonId,
      provenance,
      reading,
      workflowRunId,
    });
  } catch (error) {
    await failReadingLessonStep({ lessonId, workflowRunId });
    throw error;
  } finally {
    const urls = Object.values(audioUrls);

    if (urls.length > 0) {
      await discardUnsavedReadingClipsStep({ lessonId, urls });
    }
  }

  if (version === null) {
    return { status: "notWritten" };
  }

  await start(readingReviewWorkflow, [{ analytics, lessonId, version, words }]);

  return { check: null, imageScope: null, isLanguage: false, status: "published" };
}
