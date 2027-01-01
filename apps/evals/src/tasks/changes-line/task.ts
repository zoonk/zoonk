import { createBooleanEvaluation, createBooleanScorer } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import { type ChangesLineInput, changesLineClassifier } from "@zoonk/ai/tasks/grading/changes-line";
import { type ChangesLineExpected, TEST_CASES } from "./test-cases";

const route = createBooleanEvaluation({
  classifier: changesLineClassifier,
  toOutput: (changes): ChangesLineExpected => ({ changes }),
});

const scoreChangesLine = createBooleanScorer({
  field: "changes",
  labels: { no: "the line", yes: "something else" },
  /** A right line refused costs more than a wrong one let through. */
  missedScore: { no: 0, yes: 3 },
});

export const changesLineTask: Task<ChangesLineInput, ChangesLineExpected, ChangesLineExpected> = {
  description:
    "Decide whether what was heard for a line said out loud turns it around, such as with a not, another number or another side",
  evaluate: route,
  generate: route,
  id: "changes-line",
  latencyBudget: { p50: 1, p95: 2 },
  name: "Changes line",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "A learner sees right or wrong on the line they said",
    reason:
      "It decides alone when a recording has the line's words and more, or nearly all of them, and a right line must not be refused",
    waits: "A learner waits after speaking, within the same five seconds as the listeners",
  },
  score: scoreChangesLine,
  testCases: TEST_CASES,
};
