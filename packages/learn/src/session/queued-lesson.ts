import { type NextStopLesson } from "./next-stop";
import { type StudyBlock } from "./session-types";

/**
 * How the next stop's lesson stands as the queue reported it, before any tap: a lesson nobody asked
 * for yet reads as ready, since its Start is what asks for it.
 */
export function getQueuedLesson(block: Pick<StudyBlock, "kind" | "lesson">): NextStopLesson {
  if (block.kind !== "learn") {
    return "ready";
  }

  if (block.lesson?.status === "generating") {
    return "writing";
  }

  return block.lesson?.status === "failed" ? "failed" : "ready";
}
