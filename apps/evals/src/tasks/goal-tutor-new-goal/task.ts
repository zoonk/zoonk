import { createBooleanEvaluation } from "@/lib/evaluation-routes";
import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { goalTutorNewGoalClassifier } from "@zoonk/ai/tasks/tutor/goal-tutor-search";
import {
  type GoalTutorNewGoalExpected,
  type GoalTutorNewGoalInput,
  TEST_CASES,
} from "./test-cases";

type GoalTutorNewGoalOutput = GoalTutorNewGoalExpected;

const route = createBooleanEvaluation({
  classifier: goalTutorNewGoalClassifier,
  toOutput: (startsNewGoal): GoalTutorNewGoalOutput => ({ startsNewGoal }),
});

function toLabel(startsNewGoal: boolean | undefined): "newGoal" | "thisGoal" {
  return startsNewGoal ? "newGoal" : "thisGoal";
}

/**
 * A missed request leaves the buddy's own judgment to offer the card; a wrong one shows a new-goal
 * card, or a plan change, where an answer was wanted.
 */
const MISSED_SCORE = { newGoal: 6, thisGoal: 5 } as const;

const scoreGoalTutorNewGoal: TaskScorer<GoalTutorNewGoalExpected> = ({ output, testCase }) => {
  const { startsNewGoal } = JSON.parse(output) as GoalTutorNewGoalOutput;
  const expected = testCase.expected?.startsNewGoal;
  const classification = { expected: toLabel(expected), predicted: toLabel(startsNewGoal) };

  return {
    ...createFixedScore({
      conclusion: `Expected ${classification.expected}; got ${classification.predicted}.`,
      score: startsNewGoal === expected ? 10 : MISSED_SCORE[classification.expected],
    }),
    classification,
  };
};

export const goalTutorNewGoalTask: Task<
  GoalTutorNewGoalInput,
  GoalTutorNewGoalOutput,
  GoalTutorNewGoalExpected
> = {
  description:
    "Decide whether a learner's message to the buddy asks to start a subject, skill, language or exam their current goal doesn't cover",
  evaluate: route,
  generate: route,
  id: "goal-tutor-new-goal",
  // Asked in the same call as the search decision, under its deadline.
  latencyBudget: { p50: 1, p95: 2.5 },
  name: "Goal tutor new goal",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "Code decides whether the buddy's first step shows the new-goal card",
    reason: "A yes or no inside a live answer; cheapest that matches, with a timeout",
    waits: "A learner waits, with a timeout",
  },
  score: scoreGoalTutorNewGoal,
  testCases: TEST_CASES,
};
