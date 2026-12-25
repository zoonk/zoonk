import { type TaskSegment } from "@zoonk/learn/_components/task-header";

/** A part-right answer is a miss too. */
const MISSED = new Set<TaskSegment>(["almost", "wrong"]);

/** The lesson's answers at its end. */
export function countLessonAnswers(segments: readonly TaskSegment[]) {
  return {
    correctCount: segments.filter((segment) => segment === "right").length,
    incorrectCount: segments.filter((segment) => MISSED.has(segment)).length,
  };
}
