import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { type EvaluationRunDetails, evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import instructions from "./unsafe-prompt.prompt.md";

/**
 * In its eval, Jev 1.16.0 and Luna missed no unsafe goal. Jev refused one safe goal (dice and cards
 * in "probability theory") and Luna none; Jev is cheaper and a little faster.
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
