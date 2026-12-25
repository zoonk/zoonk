import { createBooleanEvaluation, createBooleanScorer } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import { questionGeneralityClassifier } from "@zoonk/ai/tasks/explain/question-generality";
import {
  type QuestionGeneralityExpected,
  type QuestionGeneralityInput,
  TEST_CASES,
} from "./test-cases";

type QuestionGeneralityOutput = { isGeneral: boolean };

const route = createBooleanEvaluation({
  classifier: questionGeneralityClassifier,
  toOutput: (isGeneral): QuestionGeneralityOutput => ({ isGeneral }),
});

const scoreQuestionGenerality = createBooleanScorer({
  field: "isGeneral",
  labels: { no: "personal", yes: "general" },
});

export const questionGeneralityTask: Task<
  QuestionGeneralityInput,
  QuestionGeneralityOutput,
  QuestionGeneralityExpected
> = {
  description:
    "Decide whether a quick-explanation question is general (shared by everyone who asks it) or personal (made only for the asker)",
  evaluate: route,
  generate: route,
  id: "question-generality",
  name: "Question generality",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "Code decides whether an explanation is shared",
    reason: "Code checks the label; the cheapest that matched",
    waits: "A learner waits in the explanation stream",
  },
  score: scoreQuestionGenerality,
  testCases: TEST_CASES,
};
