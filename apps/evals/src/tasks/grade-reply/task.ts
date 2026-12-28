import { createBooleanEvaluation, createBooleanScorer } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import { type GradeReplyInput, gradeReplyClassifier } from "@zoonk/ai/tasks/grading/grade-reply";
import { type GradeReplyExpected, TEST_CASES } from "./test-cases";

const route = createBooleanEvaluation({
  classifier: gradeReplyClassifier,
  toOutput: (isCorrect): GradeReplyExpected => ({ isCorrect }),
});

const scoreGradeReply = createBooleanScorer({
  field: "isCorrect",
  labels: { no: "wrong", yes: "right" },
  /** A wrong reply called right teaches the mistake; a right one called wrong only costs a retry. */
  missedScore: { no: 0, yes: 5 },
});

export const gradeReplyTask: Task<GradeReplyInput, GradeReplyExpected, GradeReplyExpected> = {
  description:
    "Decide whether a conversation reply built from tiles, one that isn't the lesson's own, is natural there and does everything the cue asks",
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
      "A wrong reply accepted teaches the mistake, so no wrong accepts; called for every reply but the lesson's own",
    waits: "A learner waits after Send",
  },
  score: scoreGradeReply,
  testCases: TEST_CASES,
};
