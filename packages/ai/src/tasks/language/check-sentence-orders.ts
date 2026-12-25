import "server-only";
import { isSameLanguage } from "@zoonk/utils/languages";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { fillPromptLanguages, getLanguagePromptContext } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import basePrompt from "./check-sentence-orders.prompt.md";

/**
 * In the `check-sentence-orders` eval (340 orders labeled by three model families), Sonnet 5.5 kept
 * 0.8% of the wrong orders and dropped 8.1% of the right ones over eight runs a case, at $9.47 per
 * 1k lessons (3 Dec 2026); high reasoning didn't help. Without the prompt's rule for words that move
 * into or out of a "when" clause, it kept 4.4%. On three runs a case (20 Nov 2026), Opus 5.5 kept
 * 0.2% but dropped 20.1%, German verb-second orders among them, at $18.06. GPT-6.2 Sol kept 12.7%,
 * and every smaller model kept more. With the clause rule, on eight runs a case (3 Dec 2026), Gemini
 * 3.8 Flash kept 0.9% and dropped 15.7% at $6.67 (59 s p95), and Gemini 4 Carbon kept none but
 * dropped 46.1% at $23.78. Once candidates could leave out a word or use a distractor tile (14 Dec
 * 2026, eight runs a case), Sonnet 5.5 kept 0.7% of the earlier cases' wrong orders against 0.6%
 * before and dropped 8.0% against 7.9%, and dropped none of the 72 right answers on the new cases;
 * Gemini 3.8 Flash kept 0.5% against 0.2% and dropped 13.7% against 15.9%. On all 19 cases x 8 runs
 * (21 Dec 2026), Sonnet 5.6 tied Sonnet 5.5: it kept 14 wrong orders to 12 and dropped 50 right ones
 * to 72, at $8.30 to $8.47 per 1k and 4.4 s p50 to 5.9 s. Once a translation could be shorter than
 * the lesson's (24 Dec 2026, four runs a case), it judged the 4 new cases without a mistake and kept
 * 9 wrong orders on the other 19 cases, against 14 in eight runs before.
 */
const defaultModel = "anthropic/claude-sonnet-5.6";
const fallbackModels = ["google/gemini-3.8-flash"] as const;

const verdicts = z.array(z.boolean());

const bilingualSchema = z.object({
  sentences: z.array(z.object({ sentenceKeep: verdicts, translationKeep: verdicts })),
});

const sameLanguageSchema = z.object({ sentences: z.array(z.object({ sentenceKeep: verdicts })) });

type SentenceOrdersCheck = {
  sentences: { sentenceKeep: boolean[]; translationKeep?: boolean[] }[];
};

export type CheckSentenceOrdersParams = {
  learnerLanguage: string;
  targetLanguage: string;
  /** In the learner's own language, translation candidates aren't reviewed. */
  sentences: readonly {
    sentence: string;
    translation: string;
    sentenceCandidates: readonly string[];
    translationCandidates: readonly string[];
  }[];
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function buildUserPrompt({
  params,
  sameLanguage,
}: {
  params: CheckSentenceOrdersParams;
  sameLanguage: boolean;
}): string {
  const languages = getLanguagePromptContext({
    targetLanguage: params.targetLanguage,
    userLanguage: params.learnerLanguage,
  });

  const sentences = params.sentences
    .map((item, index) => {
      const sentence = `
    ${index + 1}. sentence: ${item.sentence}`;

      const translation = sameLanguage
        ? ""
        : `
       translation: ${item.translation}`;

      const translationCandidates = sameLanguage
        ? ""
        : `
       translationCandidates: ${JSON.stringify(item.translationCandidates)}`;

      return `${sentence}${translation}
       sentenceCandidates: ${JSON.stringify(item.sentenceCandidates)}${translationCandidates}`;
    })
    .join("");

  const learnerLanguage = sameLanguage
    ? ""
    : `\n    LEARNER_LANGUAGE: ${languages.userLanguageName}`;

  return `
    TARGET_LANGUAGE: ${languages.targetLanguageName}${learnerLanguage}
    SENTENCES:${sentences}
  `;
}

/** Keeps or drops each candidate word order by what a native teacher accepts. */
export async function checkSentenceOrders(params: CheckSentenceOrdersParams) {
  const { analytics, model = defaultModel, reasoning, serviceTier, useFallback = true } = params;
  const sameLanguage = isSameLanguage(params);

  const systemPrompt = fillPromptLanguages({
    ...params,
    template: selectPromptVariants({
      template: basePrompt,
      variants: { bilingual: !sameLanguage, sameLanguage },
    }),
  });

  const userPrompt = buildUserPrompt({ params, sameLanguage });

  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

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
    task: "check-sentence-orders",
  });

  const data: SentenceOrdersCheck = result.output;

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
