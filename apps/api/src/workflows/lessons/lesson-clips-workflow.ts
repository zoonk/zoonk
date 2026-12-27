import { type ContentAnalytics } from "../_shared/content-analytics";
import { voiceLessonLines } from "./voice-lesson-lines";

export function getLessonClipsToken(lessonId: string): string {
  return `lesson-clips:${lessonId}`;
}

/**
 * Voices the lines a lesson's screens let learners tap, such as a dialogue's, so a tap plays a
 * stored clip instead of waiting seconds for a new one. Started with `getLessonClipsToken` once a
 * version is published and by the daily sweep, so one run at a time voices a lesson.
 */
export async function lessonClipsWorkflow(input: {
  analytics?: ContentAnalytics;
  lessonId: string;
}): Promise<void> {
  "use workflow";

  await voiceLessonLines(input);
}
