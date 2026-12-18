import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type ColdRead,
  matchesColdReadKey,
  readCold,
} from "@zoonk/ai/tasks/quality/lesson-cold-read";
import { type LessonColdReadExpected, type LessonColdReadInput, TEST_CASES } from "./test-cases";

const RIGHT_SCORE = 10;
const WRONG_SCORE = 2;

function label(canAct: boolean): string {
  return canAct ? "can act" : "can't act";
}

const scoreRead: TaskScorer<LessonColdReadExpected> = ({ output, testCase }) => {
  if (!testCase.expected) {
    throw new Error(`Test case ${testCase.id} has no label.`);
  }

  const read = JSON.parse(output) as ColdRead;
  const { decidedBy, enoughToAct, key } = testCase.expected;
  const solved = key === null || (read.answer !== null && matchesColdReadKey(read.answer, key));
  const decided = decidedBy === undefined || Boolean(read.decidedBy) === decidedBy;
  const isRight = read.enoughToAct === enoughToAct && (!enoughToAct || solved) && decided;

  const decidedNote =
    decidedBy === undefined
      ? ""
      : ` Quoted ${read.decidedBy ? `"${read.decidedBy}"` : "nothing"} as settling the move; expected ${decidedBy ? "a sentence" : "none"}.`;

  return {
    ...createFixedScore({
      conclusion: `Said ${label(read.enoughToAct)}${read.missing ? ` (missing: ${read.missing})` : ""}${key ? ` and picked "${read.answer}" for "${key}"` : ""}; expected ${label(enoughToAct)}.${decidedNote}`,
      score: isRight ? RIGHT_SCORE : WRONG_SCORE,
    }),
    classification: {
      expected: label(enoughToAct),
      predicted: read.enoughToAct && !solved ? "missed the key" : label(read.enoughToAct),
    },
  };
};

export const lessonColdReadTask: Task<LessonColdReadInput, ColdRead, LessonColdReadExpected> = {
  description:
    "Read one acting screen of a lesson as a newcomer who saw only the screens before it: say whether they can act, find what's missing, and solve a graded screen without its key",
  generate: (input) => readCold({ ...input, useFallback: false }),
  id: "lesson-cold-read",
  name: "Lesson cold read",
  priorities: {
    distribution: "shared",
    first: "cost",
    reads:
      "Code sends a screen a newcomer can't act on, or a key the reader didn't reach, to the fix round",
    reason:
      "It runs once per acting screen of every shared lesson in the background, and code acts on two fields, so the cheapest model that labels as well wins",
    waits: "Nobody: it runs with the background review after the lesson publishes",
  },
  score: scoreRead,
  testCases: TEST_CASES,
};
