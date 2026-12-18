import { createBooleanEvaluation } from "@/lib/evaluation-routes";
import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type GradeReplyInput, gradeReplyClassifier } from "@zoonk/ai/tasks/grading/grade-reply";
import { type GradeReplyExpected, TEST_CASES } from "./test-cases";

const route = createBooleanEvaluation({
  classifier: gradeReplyClassifier,
  toOutput: (isCorrect): GradeReplyExpected => ({ isCorrect }),
});

function toLabel(isCorrect: boolean | undefined): "right" | "wrong" {
  return isCorrect ? "right" : "wrong";
}

/** A wrong reply called right teaches the mistake; a right one called wrong only costs a retry. */
const MISSED_SCORE = { right: 5, wrong: 0 } as const;

const scoreGradeReply: TaskScorer<GradeReplyExpected> = ({ output, testCase }) => {
  const { isCorrect } = JSON.parse(output) as GradeReplyExpected;
  const expected = toLabel(testCase.expected?.isCorrect);
  const classification = { expected, predicted: toLabel(isCorrect) };

  return {
    ...createFixedScore({
      conclusion: `Expected ${classification.expected}; got ${classification.predicted}.`,
      score: classification.predicted === expected ? 10 : MISSED_SCORE[expected],
    }),
    classification,
  };
};

export const gradeReplyTask: Task<GradeReplyInput, GradeReplyExpected, GradeReplyExpected> = {
  description:
    "Decide whether a conversation reply built from tiles, one no listed answer matches, is natural there and does everything the cue asks",
  evaluate: route,
  generate: route,
  id: "grade-reply",
  latencyBudget: { p50: 1, p95: 2 },
  name: "Grade reply",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "A learner sees right or wrong on the reply they sent",
    reason:
      "A wrong reply accepted teaches the mistake, so no wrong accepts; called only when no listed answer matches",
    waits: "A learner waits after Send",
  },
  score: scoreGradeReply,
  testCases: TEST_CASES,
};
