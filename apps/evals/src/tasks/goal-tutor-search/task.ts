import { createBooleanEvaluation, createBooleanScorer } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import { goalTutorSearchClassifier } from "@zoonk/ai/tasks/tutor/goal-tutor-search";
import { type GoalTutorSearchExpected, type GoalTutorSearchInput, TEST_CASES } from "./test-cases";

type GoalTutorSearchOutput = GoalTutorSearchExpected;

const route = createBooleanEvaluation({
  classifier: goalTutorSearchClassifier,
  toOutput: (needsCurrentSource): GoalTutorSearchOutput => ({ needsCurrentSource }),
});

const scoreGoalTutorSearch = createBooleanScorer({
  field: "needsCurrentSource",
  labels: { no: "answer", yes: "search" },
  /** A missed search answers from law that may have changed; a needless one only makes them wait. */
  missedScore: { no: 7, yes: 5 },
});

export const goalTutorSearchTask: Task<
  GoalTutorSearchInput,
  GoalTutorSearchOutput,
  GoalTutorSearchExpected
> = {
  description:
    "Decide whether the buddy must search the web before answering a learner's message, because the answer rests on facts that change",
  evaluate: route,
  generate: route,
  id: "goal-tutor-search",
  // Past `shouldSearchFirst`'s deadline the decision is dropped.
  latencyBudget: { p50: 1, p95: 2.5 },
  name: "Goal tutor search",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "Code decides whether the buddy's first step searches",
    reason: "A yes or no inside a live answer; cheapest that matches, with a timeout",
    waits: "A learner waits, with a timeout",
  },
  score: scoreGoalTutorSearch,
  testCases: TEST_CASES,
};
