import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { NEUTRAL_ADDRESS_PROMPT } from "../_utils/address-form";
import { formatLocalContext } from "../_utils/language-context";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import taskPrompt from "./explain-wrong-answer.prompt.md";

const basePrompt = `${taskPrompt}\n${NEUTRAL_ADDRESS_PROMPT}`;

/**
 * Made once per mistake and shared, so quality wins: Terra scored 9.69 at 2.1s p50 against Sol's
 * 9.78, within noise, at half the cost (30 Oct 2026). Gemini 4 Hydrogen scored 9.14 (18 Nov 2026),
 * with a 7.2 s p50 against 2.7 s, at $10.54/1k against $1.60/1k.
 */
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["openai/gpt-6-luna", "google/gemini-3.8-flash"] as const;

const schema = z.object({ explanation: z.string() });

export type ExplainWrongAnswerSchema = z.infer<typeof schema>;

export type ExplainWrongAnswerParams = {
  question: string;
  correctAnswer: string;
  keyPoints?: string[];
  misconceptions?: string[];
  answer: string;
  language: string;
  /** The country the question's skill is set in; null is the language's own. */
  country: string | null;
  /** A language goal's question happens where this language is spoken. */
  targetLanguage?: string | null;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatList(values: readonly string[] | undefined): string {
  return values && values.length > 0 ? values.map((value) => `- ${value}`).join("\n") : "none";
}

/** Written for anyone who gives the same answer: it's stored by item and normalized answer. */
export async function explainWrongAnswer({
  analytics,
  answer,
  correctAnswer,
  country,
  keyPoints,
  language,
  misconceptions,
  model = defaultModel,
  question,
  reasoning,
  targetLanguage,
  useFallback = true,
}: ExplainWrongAnswerParams) {
  const userPrompt = `
    LANGUAGE: ${getPromptLanguageName({ language, region: country })}
${formatLocalContext({ country, language, targetLanguage })}
    QUESTION: ${question}
    CORRECT_ANSWER: ${correctAnswer}
    KEY_POINTS:
${formatList(keyPoints)}
    KNOWN_MISCONCEPTIONS:
${formatList(misconceptions)}

${formatUntrustedInput({ LEARNER_ANSWER: answer })}
  `;

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: targetLanguage ?? undefined,
    template: basePrompt,
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("explain-wrong-answer"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt,
    task: "explain-wrong-answer",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
