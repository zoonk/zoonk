import "server-only";
import { isSameLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { fillPromptLanguages, getLanguagePromptContext } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import basePrompt from "./check-sentence-orders.prompt.md";

/**
 * In the `check-sentence-orders` eval, Sonnet kept under 1% of the wrong orders and dropped fewer right
 * ones than any model that kept as few (3 Dec 2026); 5.6 tied 5.5 (21 Dec 2026).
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

export type SentenceReply = {
  conversation: { speaker: "learner" | "partner"; text: string }[];
  cue: string;
  partner: string;
};

export type CheckSentenceOrdersParams = {
  learnerLanguage: string;
  targetLanguage: string;
  /** In the learner's own language, translation candidates aren't reviewed. */
  sentences: readonly {
    sentence: string;
    translation: string;
    replies?: readonly SentenceReply[];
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

      const replies = item.replies?.length
        ? `
       replies: ${JSON.stringify(item.replies)}`
        : "";

      return `${sentence}${translation}${replies}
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
      variants: {
        bilingual: !sameLanguage,
        replies: params.sentences.some((item) => item.replies?.length),
        sameLanguage,
      },
    }),
  });

  const userPrompt = buildUserPrompt({ params, sameLanguage });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: sameLanguage ? sameLanguageSchema : bilingualSchema,
    serviceTier,
    systemPrompt,
    task: "check-sentence-orders",
    useFallback,
    userPrompt,
  });

  const data: SentenceOrdersCheck = result.output;

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
