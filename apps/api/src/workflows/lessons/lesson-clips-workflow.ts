import { type ContentAnalytics } from "../_shared/content-analytics";
import { settle } from "../_shared/workflow-report";
import { voiceSharedClip } from "../audio/voice-shared-clip";
import { findOwedLessonClipsStep, settleLessonClipsStep } from "./steps/lesson-clips-steps";

export function getLessonClipsToken(lessonId: string): string {
  return `lesson-clips:${lessonId}`;
}

/**
 * Voices the lines a lesson's screens let learners tap, such as a dialogue's, so a tap plays a
 * stored clip instead of waiting seconds for a new one. Each line is voiced on its own, so one that
 * fails never holds the rest back. Started with `getLessonClipsToken` once a version is published
 * and by the daily sweep, so one run at a time voices a lesson.
 */
export async function lessonClipsWorkflow({
  analytics,
  lessonId,
}: {
  analytics?: ContentAnalytics;
  lessonId: string;
}): Promise<void> {
  "use workflow";

  const owed = await findOwedLessonClipsStep(lessonId);

  if (owed.steps.length === 0) {
    return;
  }

  const voiced = await settle(
    "lessonClipLines",
    owed.lines.map((line) => voiceSharedClip({ ...line, ...(analytics ? { analytics } : {}) })),
  );

  await settleLessonClipsStep({
    countFailure: voiced.every((result) => result.status === "fulfilled"),
    lessonId,
    steps: owed.steps,
  });
}
