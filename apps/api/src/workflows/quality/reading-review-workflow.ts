import { type ReadingWord } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { discardUnsavedReadingClipsStep } from "../language/steps/reading-lesson-steps";
import { voiceReadingClips } from "../language/voice-reading-clips";
import { setAsidePublishedLessonStep } from "./steps/lesson-check-steps";
import {
  publishReadingFixStep,
  reviewReadingLessonStep,
  writeReadingFixStep,
} from "./steps/reading-review-steps";

type ReadingReviewStatus = "passed" | "replaced" | "republished" | "setAside";

/**
 * A reading lesson is published before its review so its first learner doesn't wait;
 * a real error found here is fixed for the learners after them.
 */
export async function readingReviewWorkflow({
  analytics,
  lessonId,
  version,
  words,
}: {
  analytics?: ContentAnalytics;
  lessonId: string;
  version: number;
  words: readonly ReadingWord[];
}): Promise<ReadingReviewStatus> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const context = { analytics, lessonId, version, words, workflowRunId };
  const review = await reviewReadingLessonStep(context);

  if (!review) {
    return "replaced";
  }

  if (review.problems.length === 0) {
    return "passed";
  }

  const { repairBase } = review;
  const fix = await writeReadingFixStep({ ...context, ...review });

  if (fix.status === "unchanged") {
    return "passed";
  }

  if (fix.status === "unfixed") {
    const setAside = await setAsidePublishedLessonStep({ lessonId, repairBase, version });
    return setAside ? "setAside" : "replaced";
  }

  if (fix.status !== "fixed") {
    return "replaced";
  }

  let audioUrls: Record<string, string> = {};

  try {
    audioUrls = await voiceReadingClips({
      ...(analytics ? { analytics } : {}),
      clips: fix.clips,
      targetLanguage: fix.targetLanguage,
    });

    const published = await publishReadingFixStep({
      audioUrls,
      lesson: fix.lesson,
      lessonId,
      provenance: fix.provenance,
      repairBase,
      replaces: version,
    });

    return published === null ? "replaced" : "republished";
  } catch (error) {
    await setAsidePublishedLessonStep({ lessonId, repairBase, version });
    throw error;
  } finally {
    const urls = Object.values(audioUrls);

    if (urls.length > 0) {
      await discardUnsavedReadingClipsStep({ lessonId, urls });
    }
  }
}
