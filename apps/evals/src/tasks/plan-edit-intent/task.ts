import { createChoiceEvaluation } from "@/lib/evaluation-routes";
import { type Task, type TestCase } from "@/lib/types";
import {
  type PlanEditParams,
  interpretPlanEdit,
  planEditKindClassifier,
} from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { CLASS_TEST_FOCUS_TEST_CASES, FOCUS_PART_TEST_CASES } from "./focus-part-cases";
import { PERSONA_TEST_CASES } from "./persona-cases";
import { type PlanEditExpected, scorePlanEditIntent } from "./scorer";
import { TEST_CASES } from "./test-cases";

/** The kinds the buddy hands this task with their words, the only calls it gets in production. */
const RESOLVED_KINDS = new Set<string>([
  "addTopics",
  "deepenTopic",
  "focusAreas",
  "reviseDeepening",
]);

/**
 * The buddy names the kind of change before this task reads its words, so a case whose every
 * accepted answer is one such kind runs with it fixed, as production does.
 */
function withBuddyKind(
  testCase: TestCase<PlanEditExpected, PlanEditParams>,
): TestCase<PlanEditExpected, PlanEditParams> {
  const { expected } = testCase;

  if (!expected) {
    return testCase;
  }

  const answers = [expected.changes, ...(expected.alternatives ?? [])];
  // A revised deepening comes back as a deepening; the buddy asks for it as a revision.
  const kinds = new Set(
    answers.flatMap((changes) =>
      changes.map((change) =>
        "revise" in change && change.revise ? "reviseDeepening" : change.kind,
      ),
    ),
  );

  const [kind] = kinds;

  return kinds.size === 1 && kind && RESOLVED_KINDS.has(kind)
    ? { ...testCase, userInput: { ...testCase.userInput, kind: kind as PlanEditParams["kind"] } }
    : testCase;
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
  ].map((testCase) => withBuddyKind(testCase)),
};
