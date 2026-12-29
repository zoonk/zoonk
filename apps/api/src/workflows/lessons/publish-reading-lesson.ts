import { start } from "workflow/api";
import { voiceAlphabetClips } from "../language/alphabet-lesson";
import {
  discardUnsavedAlphabetClipsStep,
  failAlphabetLessonStep,
  publishAlphabetLessonStep,
} from "../language/steps/alphabet-lesson-steps";
import { alphabetReviewWorkflow } from "../quality/alphabet-review-workflow";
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
  const { clips, lesson, provenance, reading, targetLanguage } = written;
  let audioUrls: Record<string, string> = {};
  let version: number | null = null;

  try {
    audioUrls = await voiceAlphabetClips({ analytics, clips, targetLanguage });

    version = await publishAlphabetLessonStep({
      audioUrls,
      lesson,
      lessonId,
      provenance,
      reading,
      workflowRunId,
    });
  } catch (error) {
    await failAlphabetLessonStep({ lessonId, workflowRunId });
    throw error;
  } finally {
    const urls = Object.values(audioUrls);

    if (urls.length > 0) {
      await discardUnsavedAlphabetClipsStep({ lessonId, urls });
    }
  }

  if (version === null) {
    return { status: "notWritten" };
  }

  await start(alphabetReviewWorkflow, [{ analytics, lessonId, version }]);

  return { check: null, imageScope: null, isLanguage: false, status: "published" };
}
