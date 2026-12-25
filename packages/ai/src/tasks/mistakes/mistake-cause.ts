import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./mistake-cause.prompt.md";

/**
 * On 23 cases × 3 runs without reasoning (9 Dec 2026), Haiku 5.5 named all 69 causes at $0.04 per
 * 1k, Flash Lite 68 at $0.20 and Luna 65 at $0.06. At its default reasoning Haiku named only 63.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["google/gemini-3.5-flash-lite", "openai/gpt-6-luna"] as const;

/**
 * Only the causes that need judgment. Time and guess are measured by code before this task runs,
 * because timing is a fact, not a reading of the answer.
 */
const mistakeCauseSchema = z.enum(["gap", "misread", "trap"]);

const schema = z.object({ cause: mistakeCauseSchema });

export type AmbiguousMistakeCause = z.infer<typeof mistakeCauseSchema>;
export type MistakeCauseSchema = z.infer<typeof schema>;

export type MistakeCauseInput = {
  correctAnswer: string;
  language: string;
  learnerAnswer: string;
  /** Of the option the learner chose; empty when there is none. */
  misconception: string;
  question: string;
  recentAccuracy: string;
};

export type MistakeCauseParams = MistakeCauseInput & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

/** Same field names in the generation prompt and the evaluation-model state. */
function toFields({
  correctAnswer,
  language,
  learnerAnswer,
  misconception,
  question,
  recentAccuracy,
}: MistakeCauseInput): Record<string, string> {
  return {
    CORRECT_ANSWER: correctAnswer,
    LANGUAGE: getPromptLanguageName({ language }),
    LEARNER_ANSWER: learnerAnswer,
    MISCONCEPTION: misconception || "none",
    QUESTION: question,
    RECENT_ACCURACY_ON_SKILL: recentAccuracy,
  };
}

export const mistakeCauseClassifier = {
  instructions: systemPrompt,
  labels: {
    gap: "The learner doesn't know the idea yet or holds a wrong idea about it.",
    misread: "The learner knows the idea but answered a different question than the one asked.",
    trap: "The learner fell for a distractor built around a classic slip.",
  } satisfies Record<AmbiguousMistakeCause, string>,
  toInput: toFields,
};

/**
 * For mixed results on the skill, where only the answer tells a gap from a misreading or a trap.
 */
export async function classifyMistakeCause({
  analytics,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
  ...input
}: MistakeCauseParams) {
  const userPrompt = Object.entries(toFields(input))
    .map(([name, value]) => `${name}: ${value}`)
    .join("\n");

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("mistake-cause"),
    systemPrompt,
    task: "mistake-cause",
    useFallback,
    userPrompt,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
