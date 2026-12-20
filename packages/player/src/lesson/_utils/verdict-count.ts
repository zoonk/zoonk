import {
  type ActivityAnswer,
  firstAssignments,
} from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityExpectedAnswer } from "@zoonk/core/library/activities/activity-expected-answer";
import { type LessonPlayerAnswer, type LessonStepResult } from "../lesson-player-types";

export type VerdictCount = { right: number; total: number };

function countFirstTries({
  answer,
  expected,
}: {
  answer: ActivityAnswer;
  expected: ActivityExpectedAnswer;
}): VerdictCount | null {
  if ((answer.kind !== "assignment" && answer.kind !== "links") || expected.kind !== "assignment") {
    return null;
  }

  const placed = answer.kind === "links" ? firstAssignments(answer) : answer;
  const pairs = Object.entries(expected.pairs);

  return {
    right: pairs.filter(([item, place]) => placed.pairs[item] === place).length,
    total: pairs.length,
  };
}

/**
 * How much of a missed answer was right, only where nothing on the screen draws it: a written
 * answer's key points, and the first tries of a board that ends all right (`firstTry`). A board that
 * marks each part already shows it. Null when it's all or nothing, or when every part was right and
 * the miss is in the form.
 */
export function getVerdictCount({
  answer,
  firstTry,
  result,
}: {
  answer: LessonPlayerAnswer | undefined;
  firstTry: boolean;
  result: Pick<LessonStepResult, "expected" | "isCorrect" | "keyPoints">;
}): VerdictCount | null {
  if (result.isCorrect) {
    return null;
  }

  const expected = result.expected?.kind === "interaction" ? result.expected.answer : null;

  const count = result.keyPoints
    ? {
        right: result.keyPoints.filter((point) => point.met).length,
        total: result.keyPoints.length,
      }
    : firstTry &&
      answer?.kind === "activity" &&
      expected &&
      countFirstTries({ answer: answer.answer, expected });

  return count && count.total > 1 && count.right < count.total ? count : null;
}
