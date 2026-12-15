import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { voiceAlphabetClips } from "../language/alphabet-lesson";
import { discardUnsavedAlphabetClipsStep } from "../language/steps/alphabet-lesson-steps";
import {
  publishAlphabetFixStep,
  reviewAlphabetLessonStep,
  writeAlphabetFixStep,
} from "./steps/alphabet-review-steps";
import { setAsidePublishedLessonStep } from "./steps/lesson-check-steps";

type AlphabetReviewStatus = "passed" | "replaced" | "republished" | "setAside";

/**
 * A language's alphabet lesson is published before its review so its first learner doesn't wait;
 * a real error found here is fixed for the learners after them.
 */
export async function alphabetReviewWorkflow({
  analytics,
  lessonId,
  version,
}: {
  analytics?: ContentAnalytics;
  lessonId: string;
  version: number;
}): Promise<AlphabetReviewStatus> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const context = { analytics, lessonId, version, workflowRunId };
  const review = await reviewAlphabetLessonStep(context);

  if (!review) {
    return "replaced";
  }

  if (review.problems.length === 0) {
    return "passed";
  }

  const { repairBase } = review;
  const fix = await writeAlphabetFixStep({ ...context, ...review });

  if (fix.status === "unfixed") {
    const setAside = await setAsidePublishedLessonStep({ lessonId, repairBase, version });
    return setAside ? "setAside" : "replaced";
  }

  if (fix.status !== "fixed") {
    return "replaced";
  }

  const remaining = await reviewAlphabetLessonStep({ ...context, lesson: fix.lesson });

  if (!remaining) {
    return "replaced";
  }

  if (remaining.problems.length > 0) {
    const setAside = await setAsidePublishedLessonStep({ lessonId, repairBase, version });
    return setAside ? "setAside" : "replaced";
  }

  let audioUrls: Record<string, string> = {};

  try {
    audioUrls = await voiceAlphabetClips({
      ...(analytics ? { analytics } : {}),
      clips: fix.clips,
      targetLanguage: fix.targetLanguage,
    });

    const published = await publishAlphabetFixStep({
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
      await discardUnsavedAlphabetClipsStep({ lessonId, urls });
    }
  }
}
