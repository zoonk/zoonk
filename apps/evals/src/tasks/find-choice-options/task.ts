import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type ChoiceOptionsFinding,
  type FindChoiceOptionsParams,
  findChoiceOptions,
} from "@zoonk/ai/tasks/research/find-choice-options";
import { TEST_CASES } from "./test-cases";

export type FindChoiceOptionsExpected = { options: number };

const scoreChoiceOptions: TaskScorer<FindChoiceOptionsExpected> = ({ output, testCase }) => {
  const found = JSON.parse(output) as ChoiceOptionsFinding;
  const expected = testCase.expected;

  if (!expected) {
    return createFixedScore({ conclusion: "No output", score: 4 });
  }

  if (found.status !== "found") {
    return createFixedScore({ conclusion: "Missed the published number", score: 8 });
  }

  return found.options === expected.options
    ? createFixedScore({ conclusion: "None", score: 10 })
    : createFixedScore({
        conclusion: `${found.options} options instead of ${expected.options}`,
        score: 4,
      });
};

export const findChoiceOptionsTask: Task<
  FindChoiceOptionsParams,
  ChoiceOptionsFinding,
  FindChoiceOptionsExpected
> = {
  description:
    "Look up how many options an exam's multiple-choice questions have, with the page that shows it, or say it isn't known",
  generate: findChoiceOptions,
  id: "find-choice-options",
  latencyBudget: { p50: 20, p95: 35 },
  name: "Find choice options",
  priorities: {
    distribution: "shared",
    first: "latency",
    reads: "Code records the exam's choice options",
    reason: "Code checks the counts; it must fit the learner's wait",
    waits: "Placement can use the options once research finishes preparing them",
  },
  score: scoreChoiceOptions,
  testCases: TEST_CASES,
};
