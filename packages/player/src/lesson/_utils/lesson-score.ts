import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { sumOf } from "@zoonk/utils/number";
import { getSegments } from "../lesson-player-screen";
import { type LessonPlayerState } from "../lesson-player-state";
import { getFirstTaps } from "./drawn-steps";

const MISSED = new Set<TaskSegment>(["almost", "wrong"]);

/** A drawn board asks about several things on one screen, so each of its first taps counts. */
export function countLessonAnswers(state: LessonPlayerState) {
  const segments = getSegments(state);

  const answered = segments.flatMap((segment, index) => {
    const isOpener = state.openerIds.includes(state.queue[index] ?? "");

    if (isOpener || (segment !== "right" && !MISSED.has(segment))) {
      return [];
    }

    const [correctCount, incorrectCount] = segment === "right" ? [1, 0] : [0, 1];
    return getFirstTaps(state, state.queue[index] ?? "") ?? { correctCount, incorrectCount };
  });

  return {
    correctCount: sumOf(answered.map((answer) => answer.correctCount)),
    incorrectCount: sumOf(answered.map((answer) => answer.incorrectCount)),
  };
}
