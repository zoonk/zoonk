import "server-only";
import { isSameLanguage } from "@zoonk/utils/languages";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { fillPromptLanguages, getLanguagePromptContext } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import basePrompt from "./language-sentence-orders.prompt.md";

/**
 * Finds candidates generously, since `checkSentenceOrders` reviews each one. On the eval's 13 lessons
 * through that review, with shorter translations asked for (24 Dec 2026), Terra at medium passed 337
 * of 364 order checks at $14.27 per 1k lessons, its 4 wrong orders all "É alta" for "Ela é alta";
 * Haiku 5.5 at low passed 330 with 1 wrong order at $5.89; Gemini Helium at medium passed 171 of 182
 * with 4 wrong ones at $18.29. On ten more runs of the two lessons with shorter translations, Terra
 * found "Qual é seu telefone?" for "Qual é seu número de telefone?" in 9 and Haiku in 5, so Terra
 * stays: refusing a right answer is what learners report. At low, its level until then ($8.48), Terra
 * found it in none of 4. Helium at low missed twice as many right orders as at medium (21 Dec 2026).
 */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "medium";
const fallbackModels = [{ model: "google/gemini-helium", reasoning: "medium" }] as const;

const orders = z.array(z.string());

const bilingualSchema = z.object({
  sentences: z.array(
    z.object({ otherOrders: orders, otherTranslationOrders: orders, shorterTranslations: orders }),
  ),
});

/** A learner reading the app in the language they learn builds the sentence itself both ways. */
const sameLanguageSchema = z.object({ sentences: z.array(z.object({ otherOrders: orders })) });

/** A list of its own makes the model look for shorter translations, which it rarely lists among the orders. */
type WrittenOrders = {
  sentences: {
    otherOrders: string[];
    otherTranslationOrders?: string[];
    shorterTranslations?: string[];
  }[];
};

export type LanguageSentenceOrders = {
  sentences: { otherOrders: string[]; otherTranslationOrders?: string[] }[];
};

export type LanguageSentenceOrdersParams = {
  learnerLanguage: string;
  targetLanguage: string;
  /** The bank's other tiles: `distractors` beside the sentence's words, `translationDistractors` beside the translation's. */
  sentences: readonly {
    distractors?: readonly string[];
    sentence: string;
    translation: string;
    translationDistractors?: readonly string[];
  }[];
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function tiles(label: string, words: readonly string[] = []): string {
  return words.length > 0 ? `\n       ${label}: ${words.join(" | ")}` : "";
}

function buildUserPrompt({
  params,
  sameLanguage,
}: {
  params: LanguageSentenceOrdersParams;
  sameLanguage: boolean;
}): string {
  const languages = getLanguagePromptContext({
    targetLanguage: params.targetLanguage,
    userLanguage: params.learnerLanguage,
  });

  const sentences = params.sentences
    .map((item, index) =>
      sameLanguage
        ? `
    ${index + 1}. sentence: ${item.sentence}${tiles("distractors", item.distractors)}`
        : `
    ${index + 1}. sentence: ${item.sentence}${tiles("distractors", item.distractors)}
       translation: ${item.translation}${tiles("translationDistractors", item.translationDistractors)}`,
    )
    .join("");

  const learnerLanguage = sameLanguage
    ? ""
    : `\n    LEARNER_LANGUAGE: ${languages.userLanguageName}`;

  return `
    TARGET_LANGUAGE: ${languages.targetLanguageName}${learnerLanguage}
    SENTENCES:${sentences}
  `;
}

/** Candidate other word orders for a lesson's sentences and their translations. */
export async function generateLanguageSentenceOrders(params: LanguageSentenceOrdersParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    serviceTier,
    useFallback = true,
  } = params;

  const sameLanguage = isSameLanguage(params);

  const systemPrompt = fillPromptLanguages({
    ...params,
    template: selectPromptVariants({
      template: basePrompt,
      variants: { bilingual: !sameLanguage, sameLanguage },
    }),
  });

  const userPrompt = buildUserPrompt({ params, sameLanguage });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    reasoning,
    serviceTier,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object<WrittenOrders>({
          schema: sameLanguage ? sameLanguageSchema : bilingualSchema,
        }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task: "language-sentence-orders",
  });

  const data: LanguageSentenceOrders = {
    sentences: result.output.sentences.map(
      ({ otherOrders, otherTranslationOrders = [], shorterTranslations = [] }) => ({
        otherOrders,
        otherTranslationOrders: [...otherTranslationOrders, ...shorterTranslations],
      }),
    ),
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
