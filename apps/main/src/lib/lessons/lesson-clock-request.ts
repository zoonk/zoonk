import { type LessonClockInput } from "@zoonk/core/lesson-player/lesson-clock-contract";
import { type LessonClockOutcome } from "@zoonk/core/lesson-player/update-lesson-clock";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";

export async function sendLessonClock({
  input,
  lessonId,
}: {
  input: LessonClockInput;
  lessonId: string;
}): Promise<LessonClockOutcome | null> {
  return postToApp<LessonClockOutcome>({
    body: input,
    keepalive: true,
    path: `/api/library/lessons/${encodeURIComponent(lessonId)}/clock`,
  });
}
