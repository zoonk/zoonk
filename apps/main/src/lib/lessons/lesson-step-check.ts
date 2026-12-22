import { type LessonStepAnswer } from "@zoonk/core/lesson-player/contract";
import { sketchPhotoAttempt } from "@zoonk/core/library/activities/sketch-contract";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { type LessonCheckOutcome } from "@zoonk/player/lesson/lesson-player-types";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";

/** The player resends a failure with the same `attemptId`, so it's saved once. */
export async function checkLessonStep({
  stepId,
  ...input
}: {
  answer: LessonStepAnswer;
  attemptId?: string;
  durationMs: number;
  runId: string;
  stepId: string;
  usedHelp: boolean;
}): Promise<LessonCheckOutcome> {
  const photoId =
    input.answer.kind === "activity" && input.answer.answer.kind === "sketchPhoto"
      ? sketchPhotoAttempt(input.answer.answer.pathname)
      : undefined;

  const outcome = await postToApp<LessonCheckOutcome>({
    body: { ...input, attemptId: photoId ?? input.attemptId, timeZone: getLocalTimeZone() },
    path: `/api/steps/${encodeURIComponent(stepId)}/checks`,
  });

  return outcome ?? { status: "failed" };
}
