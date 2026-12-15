import {
  type ActivityAnswer,
  firstAssignments,
} from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityExpectedAnswer } from "@zoonk/core/library/activities/activity-expected-answer";
import { timelineHits } from "@zoonk/core/library/activities/templates/_utils/timeline";
import { type LessonPlayerAnswer, type LessonStepResult } from "../lesson-player-types";

export type VerdictCount = { right: number; total: number };

function countArrangement({
  answer,
  expected,
}: {
  answer: ActivityAnswer;
  expected: ActivityExpectedAnswer;
}): VerdictCount | null {
  if ((answer.kind === "assignment" || answer.kind === "links") && expected.kind === "assignment") {
    const placed = answer.kind === "links" ? firstAssignments(answer) : answer;
    const pairs = Object.entries(expected.pairs);

    return {
      right: pairs.filter(([item, place]) => placed.pairs[item] === place).length,
      total: pairs.length,
    };
  }

  if (answer.kind === "timeline" && expected.kind === "timeline") {
    return {
      right: timelineHits({ placements: answer.placements, targets: expected.targets }).size,
      total: expected.targets.length,
    };
  }

  if (answer.kind === "order" && expected.kind === "order") {
    return {
      right: expected.ids.filter((id, index) => answer.ids[index] === id).length,
      total: expected.ids.length,
    };
  }

  if (answer.kind === "links" && expected.kind === "links") {
    const made = new Set(answer.links.map((link) => `${link.from}\n${link.to}`));

    return {
      right: expected.links.filter((link) => made.has(`${link.from}\n${link.to}`)).length,
      total: expected.links.length,
    };
  }

  return null;
}

/**
 * How much was right on the first try, where it has parts the learner can count: a written
 * answer's key points, an arrangement's tiles, pairs or links. Null when it's all or nothing, or when
 * every part was right and the miss is in the form.
 */
export function getVerdictCount({
  answer,
  result,
}: {
  answer: LessonPlayerAnswer | undefined;
  result: Pick<LessonStepResult, "expected" | "isCorrect" | "keyPoints">;
}): VerdictCount | null {
  if (result.isCorrect && answer?.kind === "matchColumns" && answer.mistakes === 1) {
    const total = answer.userPairs.length;
    return { right: total - 1, total };
  }

  const expected = result.expected?.kind === "interaction" ? result.expected.answer : null;

  if (result.isCorrect && expected?.kind !== "assignment") {
    return null;
  }

  const count = result.keyPoints
    ? {
        right: result.keyPoints.filter((point) => point.met).length,
        total: result.keyPoints.length,
      }
    : answer?.kind === "activity" &&
      expected &&
      countArrangement({ answer: answer.answer, expected });

  return count && count.total > 1 && count.right < count.total ? count : null;
}
