import { createDeterministicStringFieldScorer } from "@/lib/deterministic-string-field-scorer";
import { type Task } from "@/lib/types";
import {
  EXAM_IDENTITY_INSTRUCTIONS,
  type ExamDescription,
  evaluateExamIdentityPair,
  isSameExam,
} from "@zoonk/ai/tasks/research/exam-identity-decision";
import { TEST_CASES } from "./test-cases";

export type ExamIdentityInput = { candidate: ExamDescription; request: ExamDescription };
export type ExamIdentityExpected = { same: "true" | "false" };

async function decidePair(input: ExamIdentityInput & { model: string }) {
  const run = await evaluateExamIdentityPair({
    candidate: input.candidate,
    fallbackModel: input.model,
    model: input.model,
    request: input.request,
  });

  return {
    data: { same: String(isSameExam(run.probability)) },
    probabilities: { true: run.probability },
    systemPrompt: EXAM_IDENTITY_INSTRUCTIONS,
    usage: run.usage,
    userPrompt: run.state,
  };
}

export const examIdentityDecisionTask: Task<
  ExamIdentityInput,
  { same: string },
  ExamIdentityExpected
> = {
  description: "Decide whether a stored exam blueprint is the requested exam under another name",
  evaluate: decidePair,
  generate: decidePair,
  id: "exam-identity-decision",
  name: "Exam identity decision",
  priorities: {
    distribution: "shared",
    first: "cost",
    reads: "Code decides whether a requested exam matches a stored blueprint",
    reason: "Code checks the answer; the cheapest model that got every pair right",
    waits: "A learner waits in onboarding",
  },
  score: createDeterministicStringFieldScorer<ExamIdentityExpected>({
    expectedLabel: "Expected",
    field: "same",
    generatedLabel: "Generated",
    getAcceptedValues: (expected) => (expected ? [expected.same] : []),
  }),
  testCases: TEST_CASES,
};
