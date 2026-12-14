import { createDeterministicStringFieldScorer } from "@/lib/deterministic-string-field-scorer";
import { createChoiceEvaluation } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import {
  type ChangingFactsParams,
  type ChangingFactsSchema,
  type ChangingFactsTopic,
  changingFactsClassifier,
  classifyChangingFacts,
} from "@zoonk/ai/tasks/research/changing-facts";
import { TEST_CASES } from "./test-cases";

export type ChangingFactsExpected = { topics: readonly ChangingFactsTopic[] };

export const changingFactsTask: Task<
  ChangingFactsParams,
  ChangingFactsSchema,
  ChangingFactsExpected
> = {
  description:
    "Detect goals that depend on facts that change over time: exams, regulations or a branded product",
  evaluate: createChoiceEvaluation({
    classifier: changingFactsClassifier,
    toOutput: (topic) => ({ topic }),
  }),
  generate: classifyChangingFacts,
  id: "changing-facts",
  name: "Changing facts",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "Code routes a goal to exam, regulation or product research",
    reason: "A label decided by code checks; the cheapest model that matches the labels",
    waits: "Goal research needs the topic before looking for sources",
  },
  score: createDeterministicStringFieldScorer<ChangingFactsExpected>({
    expectedLabel: "Expected topic",
    field: "topic",
    generatedLabel: "Generated topic",
    getAcceptedValues: (expected) => expected?.topics ?? [],
  }),
  testCases: TEST_CASES,
};
