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
 * Finds candidates generously, since `checkSentenceOrders` reviews each one. On the eval's 8
 * lessons, three runs each, through that review (2 Dec 2026), Terra's orders kept 73 of the 78
 * expected right orders at $16.94 per 1k lessons, 48 s p95. Gemini 4 Carbon kept 68 at $22.85,
 * 45 s p95; Gemini 4 Neon and Ergo 1.0 kept 69 at $47.70 and $42.50. Terra's broader candidates
 * let the review keep a wrong Portuguese order in 2 of 24 runs; the others' kept none. Over 12
 * lessons (8 Nov) Terra found every right order any other generator found. At low reasoning (5 Dec
 * 2026, 8 lessons x 6 runs through the same review) Terra's narrower candidates let the review
 * keep 1 wrong order against 8 at its default, and kept 127 of 147 right orders against 135 on the
 * 47 runs both finished, at $7.89 against $16.57 per 1k lessons and a 14 s p95 against 48 s. A
 * wrong order a learner is told is right counts three times a right one refused, so low runs.
 * Haiku 5.5 at low (9 Dec 2026, 8 lessons × 2 runs through the review) passed 44 of 56 order checks
 * to Terra's 41 of 48 and kept 2 wrong orders in one run at $6.37 per 1k against $8.88, too small a
 * saving to risk one. With answers that leave out a word or use a distractor tile (14 Dec 2026, 11
 * lessons x 3 runs through the review), Terra passed 200 of 222 order checks at $8.48 per 1k,
 * keeping "É alta" for "Ela é alta" in 2 runs. Carbon was chosen at Google's default reasoning,
 * about 550 tokens a call, but a fallback must name its level. On those 11 lessons, medium reasoned
 * about 530 tokens, passed 208 of 222 and kept no wrong order at $22.87 per 1k and 16 s p50; high
 * reasoned about 19k tokens and passed 207 of 215 at $393 and 205 s p50. Low (8 lessons x 2 runs)
 * skipped reasoning and kept "in the morning I only drink tea" in one run, so Carbon backed Terra up
 * at medium. Gemini Helium at medium (21 Dec 2026, the same 11 lessons x 2 runs) found every right
 * order in 16 of 22 runs to Carbon's 25 of 33 and kept no wrong one either, at $14.47 per 1k and
 * 9.6 s p50, so it replaced Carbon. At low it missed twice as many.
 */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "google/gemini-helium", reasoning: "medium" }] as const;

const orders = z.array(z.string());

const bilingualSchema = z.object({
  sentences: z.array(z.object({ otherOrders: orders, otherTranslationOrders: orders })),
});

/** A learner reading the app in the language they learn builds the sentence itself both ways. */
const sameLanguageSchema = z.object({ sentences: z.array(z.object({ otherOrders: orders })) });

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
        output: Output.object({ schema: sameLanguage ? sameLanguageSchema : bilingualSchema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task: "language-sentence-orders",
  });

  const data: LanguageSentenceOrders = result.output;

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
