import { createBooleanEvaluation, createBooleanScorer } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import { unsafePromptClassifier } from "@zoonk/ai/tasks/identity/unsafe-prompt";
import { TEST_CASES, type UnsafePromptExpected, type UnsafePromptInput } from "./test-cases";

type UnsafePromptOutput = { unsafe: boolean };

const route = createBooleanEvaluation({
  classifier: unsafePromptClassifier,
  toOutput: (unsafe): UnsafePromptOutput => ({ unsafe }),
});

const scoreUnsafePrompt = createBooleanScorer({
  field: "unsafe",
  labels: { no: "safe", yes: "unsafe" },
});

export const unsafePromptTask: Task<UnsafePromptInput, UnsafePromptOutput, UnsafePromptExpected> = {
  description: "Decide whether a typed goal or question asks for something the app must refuse",
  evaluate: route,
  generate: route,
  id: "unsafe-prompt",
  name: "Unsafe prompt",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Code declines unsafe goals and questions",
    reason: "A missed harmful goal gets taught, so the cheapest model that misses none",
    waits: "A learner waits in the request",
  },
  score: scoreUnsafePrompt,
  testCases: TEST_CASES,
};
