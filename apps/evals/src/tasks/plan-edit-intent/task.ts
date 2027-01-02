import { createChoiceEvaluation } from "@/lib/evaluation-routes";
import { type Task, type TestCase } from "@/lib/types";
import {
  type PlanEditInput,
  type PlanEditParams,
  interpretPlanEdit,
  planEditKindClassifier,
} from "@zoonk/ai/tasks/plans/plan-edit-intent";
import {
  CLASS_TEST_FOCUS_TEST_CASES,
  FOCUS_PART_TEST_CASES,
  WEAK_TOPIC_TEST_CASES,
} from "./focus-part-cases";
import { PERSONA_TEST_CASES } from "./persona-cases";
import { type PlanEditExpected, scorePlanEditIntent } from "./scorer";
import { TEST_CASES } from "./test-cases";

/** Production always names the kind; a request that asks for no change runs as a focus. */
function withBuddyKind({
  expected,
  userInput,
  ...testCase
}: TestCase<PlanEditExpected, PlanEditInput>): TestCase<PlanEditExpected, PlanEditParams> {
  const [change] = expected?.changes ?? [];
  // A revised deepening comes back as a deepening; the buddy asks for it as a revision.
  const kind = change?.revise ? "reviseDeepening" : (change?.kind ?? "focusAreas");

  return { ...testCase, expected, userInput: { ...userInput, kind } };
}

export const planEditIntentTask: Task<PlanEditParams, unknown, PlanEditExpected> = {
  description: "Turn a learner's plain-words request into the plan changes the planner applies",
  evaluate: createChoiceEvaluation({
    classifier: planEditKindClassifier,
    toOutput: (kind) => ({ kind }),
  }),
  evaluationLabel: "kind",
  generate: interpretPlanEdit,
  id: "plan-edit-intent",
  name: "Plan edit intent",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "Code turns a typed plan change into plan edits",
    reason: "Code checks the edit; the cheapest that passed",
    waits: "A learner waits in the buddy's answer",
  },
  score: scorePlanEditIntent,
  testCases: [
    ...TEST_CASES,
    ...PERSONA_TEST_CASES,
    ...FOCUS_PART_TEST_CASES,
    ...CLASS_TEST_FOCUS_TEST_CASES,
    ...WEAK_TOPIC_TEST_CASES,
  ].map((testCase) => withBuddyKind(testCase)),
};
