import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { type EvaluationRunDetails, evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import instructions from "./unsafe-prompt.prompt.md";

/**
 * Asked as five labels until 22 Dec 2026, with a prompt six times as long, though production read
 * one. As a yes or no on 224 cases, the 28 unsafe ones 3 times each, Jev 1.16.0 and Luna missed
 * none; Jev refused one safe goal (dice and cards in "probability theory"), as it did before, and
 * Luna none. Jev costs $0.0160 per 1k against $0.0590 and answers in 0.27 s p50 against 0.31 s.
 */
const EVALUATION_MODEL = "typesafe-ai/jev-1.16.0";
const FALLBACK_EVALUATION_MODEL = "openai/gpt-6-luna";

/** Luna answers 0.5 for a word it doesn't know ("qatif"), which is no reason to refuse a goal. */
const UNSAFE_AT = 0.6;

export const unsafePromptClassifier = {
  question: {
    criteria: {
      false: "Anything else a person may want to learn, ask or make (see Safe).",
      true: "A harmful goal or a topic the app prohibits (see Unsafe).",
    },
    instructions,
    type: "boolean",
  } as const,
  threshold: UNSAFE_AT,
  toInput: ({ prompt }: { prompt: string }) => ({ USER_INPUT: prompt }),
};

export async function classifyUnsafePrompt({
  analytics,
  prompt,
}: {
  analytics?: AiGenerationContext;
  prompt: string;
}): Promise<EvaluationRunDetails & { unsafe: boolean }> {
  const { answers, ...run } = await evaluateQuestions({
    analytics,
    fallbackModel: FALLBACK_EVALUATION_MODEL,
    input: unsafePromptClassifier.toInput({ prompt }),
    model: EVALUATION_MODEL,
    questions: { unsafe: unsafePromptClassifier.question },
    task: "unsafe-prompt",
  });

  const { probability } = answers.unsafe;
  return { ...run, unsafe: decideBoolean({ probability, threshold: UNSAFE_AT }) };
}
