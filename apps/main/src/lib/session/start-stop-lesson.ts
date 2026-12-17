import "server-only";
import {
  type LibraryLessonStartOutcome,
  startLibraryLesson,
} from "@zoonk/core/lesson-player/start-library-lesson";
import { startStop } from "@zoonk/core/stops/start-stop";
import { type StartStopInput } from "@zoonk/core/stops/stop-action-contract";

/**
 * Starts the stop a lesson's page was opened for, then the lesson inside it. A stop that's over, or
 * gone from its path, sends the learner to Today instead of starting the lesson on its own.
 */
export async function startStopLesson({
  lessonId,
  stop,
}: {
  lessonId: string;
  stop: StartStopInput;
}): Promise<LibraryLessonStartOutcome | { opening: { kind: "today" }; status: "opened" }> {
  const started = await startStop(stop);

  if (started.status === "lessonRefused") {
    return started.refusal;
  }

  if (started.status === "unauthorized") {
    return { status: started.status };
  }

  return started.status === "started" &&
    started.opening.kind === "lesson" &&
    started.opening.lessonId === lessonId
    ? startLibraryLesson({
        input: { studySessionId: started.opening.sessionId, timeZone: stop.timeZone },
        lessonId,
      })
    : { opening: { kind: "today" }, status: "opened" };
}
