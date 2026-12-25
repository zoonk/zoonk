import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { NEUTRAL_ADDRESS_PROMPT } from "../_utils/address-form";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import taskPrompt from "./answer-from-material.prompt.md";

const systemPrompt = `${taskPrompt}\n${NEUTRAL_ADDRESS_PROMPT}`;

/**
 * Luna and Flash Lite both scored 10.0 on the answer-from-material eval; Luna is cheaper (27 Sep
 * 2026).
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite", "anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ answer: z.string(), found: z.boolean(), refs: z.array(z.string()) });

export type MaterialAnswer = z.infer<typeof schema>;

export type AnswerFromMaterialInput = { language: string; material: string; question: string };

export type AnswerFromMaterialParams = AnswerFromMaterialInput & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

/** Says when the material doesn't cover a question instead of answering from general knowledge. */
export async function answerFromMaterial({
  analytics,
  language,
  material,
  model = defaultModel,
  question,
  reasoning,
  useFallback = true,
}: AnswerFromMaterialParams) {
  const userPrompt = `LANGUAGE: ${getPromptLanguageName({ language })}

${formatUntrustedInput({ MATERIAL: material, QUESTION: question })}`;

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("answer-from-material"),
    systemPrompt,
    task: "answer-from-material",
    useFallback,
    userPrompt,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
