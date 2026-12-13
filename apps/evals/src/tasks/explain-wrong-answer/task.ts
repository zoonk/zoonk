import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type OptionalCountry, type Task } from "@/lib/types";
import {
  type ExplainWrongAnswerParams,
  type ExplainWrongAnswerSchema,
  explainWrongAnswer,
} from "@zoonk/ai/tasks/grading/explain-wrong-answer";
import { EXPLAIN_WRONG_ANSWER_CRITERIA } from "./criteria";
import { TEST_CASES } from "./test-cases";

export const explainWrongAnswerTask: Task<
  OptionalCountry<ExplainWrongAnswerParams>,
  ExplainWrongAnswerSchema
> = {
  criteria: EXPLAIN_WRONG_ANSWER_CRITERIA,
  description:
    "Explain why a typed or spoken answer is wrong, for everyone who gives the same answer (stored and reused)",
  generate: (input) => explainWrongAnswer({ ...input, country: input.country ?? null }),
  id: "explain-wrong-answer",
  name: "Explain wrong answer",
  priorities: {
    comparison: {
      criteria: {
        accuracy: "counts",
        clarity: "counts",
        diagnosis: "counts",
        reusableTone: "counts",
      },
      preference: "canBlock",
      trade: COMPARISON_TRADES.core,
      weights: { accuracy: 3 },
    },
    distribution: "shared",
    first: "quality",
    reads: "A learner reads why their answer is wrong",
    reason: "Made once per mistake and shared, so quality wins",
    waits: "A learner waits when no stored explanation exists",
  },
  testCases: TEST_CASES,
};
