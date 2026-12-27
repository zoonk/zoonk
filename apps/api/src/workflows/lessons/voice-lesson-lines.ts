import { type ContentAnalytics } from "../_shared/content-analytics";
import { settle } from "../_shared/workflow-report";
import { voiceSharedClip } from "../audio/voice-shared-clip";
import { findOwedLessonClipsStep, settleLessonClipsStep } from "./steps/lesson-clips-steps";

/**
 * Voices each line a lesson's screens still owe, on its own, so one that fails never holds the rest back.
 */
export async function voiceLessonLines({
  analytics,
  lessonId,
}: {
  analytics?: ContentAnalytics;
  lessonId: string;
}): Promise<void> {
  const owed = await findOwedLessonClipsStep(lessonId);

  if (owed.steps.length === 0) {
    return;
  }

  const voiced = await settle(
    "lessonClipLines",
    owed.lines.map((line) => voiceSharedClip({ ...line, analytics })),
  );

  await settleLessonClipsStep({
    countFailure: voiced.every((result) => result.status === "fulfilled"),
    lessonId,
    steps: owed.steps,
  });
}
