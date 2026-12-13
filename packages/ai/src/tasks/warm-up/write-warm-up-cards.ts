import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { formatLocalContext } from "../_utils/language-context";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { rawWarmUpCardSchema } from "./warm-up-cards";
import promptTemplate from "./write-warm-up-cards.prompt.md";

/**
 * Luna scored 8.59 on the warm-up-cards eval at 13 s p50 (3 Nov 2026), reading about 1,700 tokens
 * and writing 1,300 for $0.0008 a deck. On four cases with an earlier prompt it scored 7.75, ahead
 * of Gemini 3.8 Flash (7.03), Flash Lite (6.82, 5 s) and Haiku (6.76, 72 s). On 8 cases (11 Nov
 * 2026), Luna scored 8.40 at $0.75/1k, and Muse Ember 7.46 at 6 s p50 for $1.71/1k; Ember won a
 * blind read 6 to 1 against Flash Lite (7.10, $3.63/1k), so it falls back first.
 * Muse Ember 1.1 replaced 1.0 on 9 Dec 2026: at low reasoning, 7.27 against 7.23 on 11 cases at
 * 11 s against 23 s p50 for $1.21 against $1.66/1k at list price.
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "low";

const fallbackModels = [
  "meta/muse-ember-1.1",
  "google/gemini-3.5-flash-lite",
  "anthropic/claude-haiku-5.5",
] as const;

const schema = z.object({ cards: z.array(rawWarmUpCardSchema) });

export type WarmUpGoalKind = "exam" | "language" | "learn";

export type WriteWarmUpCardsParams = {
  practitioner?: boolean;
  /** The goal's general form, never the learner's words: the deck is shared. */
  goal: string;
  kind: WarmUpGoalKind;
  language: string;
  /** The goal's content country, normalized; null is the language's own. Shared with the deck. */
  country: string | null;
  /** An exam's subject areas, named by its public blueprint. */
  subjects?: string[];
  targetLanguage?: string;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatTargetLanguage({ language, targetLanguage }: WriteWarmUpCardsParams): string {
  return targetLanguage
    ? getPromptLanguageName({ language: targetLanguage, userLanguage: language })
    : "the one GOAL names";
}

function buildSystemPrompt(params: WriteWarmUpCardsParams): string {
  const template = selectPromptVariants({
    template: promptTemplate,
    variants: {
      exam: params.kind === "exam",
      language: params.kind === "language",
      learn: params.kind === "learn",
      practitioner: Boolean(params.practitioner),
    },
  });

  return fillPromptLanguages({
    learnerLanguage: params.language,
    learnerRegion: params.country,
    targetLanguage: params.targetLanguage,
    template,
  }).replaceAll("{{TARGET_LANGUAGE}}", "the language GOAL names");
}

function formatInputs(params: WriteWarmUpCardsParams): string {
  return [
    `LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}`,
    params.kind === "language" && `TARGET_LANGUAGE: ${formatTargetLanguage(params)}`,
    params.kind === "exam" && `SUBJECTS: ${params.subjects?.join("; ") || "none"}`,
    formatLocalContext({
      country: params.country,
      language: params.language,
      targetLanguage: params.targetLanguage,
    }),
  ]
    .filter(Boolean)
    .join("\n");
}

export async function generateWarmUpCards(params: WriteWarmUpCardsParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    serviceTier,
    useFallback = true,
  } = params;

  const systemPrompt = buildSystemPrompt(params);

  const userPrompt = `${formatInputs(params)}\n\n${formatUntrustedInput({ GOAL: params.goal })}\n`;
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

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
    libraryInput: true,
    systemPrompt,
    task: "warm-up-cards",
  });

  return {
    data: { cards: result.output.cards },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
