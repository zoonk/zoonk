import { type NextStopLesson } from "./next-stop-screen";
import { type LessonReadiness } from "./session-types";

export type ShownLesson = { generationId: string | null; lesson: NextStopLesson };

/**
 * Readiness names the run writing a lesson from the moment a tap is answered, so a wait whose answer
 * names none is over: the lesson is written, or it couldn't be.
 */
export function getShownLesson({
  generationId,
  lesson,
  read,
}: ShownLesson & { read: LessonReadiness | null }): ShownLesson {
  if (!read) {
    return { generationId, lesson };
  }

  if (read.status === "generating") {
    return { generationId: read.generationId ?? generationId, lesson: "writing" };
  }

  return { generationId: null, lesson: read.status === "ready" ? "ready" : "failed" };
}
