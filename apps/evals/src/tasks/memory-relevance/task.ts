import { createBooleanEvaluation, createBooleanScorer } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import {
  type MemoryRelevanceInput,
  memoryRelevanceClassifier,
} from "@zoonk/ai/tasks/memory/memory-relevance";
import { PERSONA_TEST_CASES } from "./persona-cases";
import { type MemoryRelevanceExpected, TEST_CASES } from "./test-cases";

type MemoryRelevanceOutput = { relevant: boolean };

const route = createBooleanEvaluation({
  classifier: memoryRelevanceClassifier,
  toOutput: (relevant): MemoryRelevanceOutput => ({ relevant }),
});

const scoreMemoryRelevance = createBooleanScorer({
  field: "relevant",
  labels: { no: "irrelevant", yes: "relevant" },
});

export const memoryRelevanceTask: Task<
  MemoryRelevanceInput,
  MemoryRelevanceOutput,
  MemoryRelevanceExpected
> = {
  description: "Decide whether an AI task should read one fact from a learner's memory",
  evaluate: route,
  generate: route,
  id: "memory-relevance",
  name: "Memory relevance",
  priorities: {
    distribution: "private",
    first: "latency",
    reads: "Code picks which facts reach a task's prompt",
    reason: "It sits in front of calls a learner waits on",
    waits: "A learner waits: tutor, plans and lessons wait on it",
  },
  score: scoreMemoryRelevance,
  testCases: [...TEST_CASES, ...PERSONA_TEST_CASES],
};
