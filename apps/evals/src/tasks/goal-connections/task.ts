import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task } from "@/lib/types";
import { type GoalConnectionsInput } from "@zoonk/ai/tasks/curriculum/goal-connections";
import { PLAIN_LANGUAGE_CRITERION, readCriteria } from "../plain-language-criterion";
import { GOAL_CONNECTIONS_SCORE_CATEGORIES } from "./score-categories";
import {
  type GoalConnectionsEvalOutput,
  checkGoalConnections,
  generateGoalConnections,
} from "./scorer";
import { TEST_CASES } from "./test-cases";

export const goalConnectionsTask: Task<GoalConnectionsInput, GoalConnectionsEvalOutput> = {
  codeChecks: checkGoalConnections,
  criteria: readCriteria(GOAL_CONNECTIONS_SCORE_CATEGORIES, PLAIN_LANGUAGE_CRITERION),
  description:
    "For a plan that answers one narrow question, write one sentence per skill on what it settles in the question: code checks, then a judge",
  generate: generateGoalConnections,
  id: "goal-connections",
  name: "Goal connections",
  priorities: {
    comparison: {
      criteria: {
        accuracy: "counts",
        phoneLine: "counts",
        plainLanguage: "counts",
        settles: "counts",
      },
      preference: "separates",
      trade: COMPARISON_TRADES.private,
      weights: { accuracy: 3 },
    },
    distribution: "private",
    first: "cost",
    reads:
      "A learner reads one line under each lesson's title on Today and in the plan, on a phone, before starting it; the tutor reads it too",
    reason:
      "Written once for one learner's narrow plan, so nothing spreads its cost; the cheapest model that says each lesson's role truly",
    waits: "Nobody: it runs in the background after a narrow goal's plan is saved",
  },
  score: ({ output, testCase }) =>
    scoreWithCodeChecks({
      check: (value) => checkGoalConnections({ output: value, testCase }),
      output,
      scoreCategories: GOAL_CONNECTIONS_SCORE_CATEGORIES,
      testCase,
    }),
  scoreCategories: GOAL_CONNECTIONS_SCORE_CATEGORIES,
  testCases: TEST_CASES,
};
