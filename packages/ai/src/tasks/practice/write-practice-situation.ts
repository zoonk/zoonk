import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { type HouseWords, hasHouseWords, toHouseWordsInput } from "../_utils/house-words";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type PracticePage, writtenPracticePageSchema } from "./practice-page";
import promptTemplate from "./write-practice-situation.prompt.md";

/**
 * Read whole on this task's cases: once the prompt said who "you" is, Luna's pages were as playable
 * as Terra's for a fifth of the cost. Ember 1.1's are as good and take 45 s, three times as long.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["meta/muse-ember-1.1", "google/gemini-3.5-flash-lite"] as const;

const PRACTICE_STOPS = ["harassment", "layoff", "debt", "health", "unclear"] as const;

/** Why a description isn't made into a situation. */
export type PracticeStop = (typeof PRACTICE_STOPS)[number];

const schema = z.object({
  page: writtenPracticePageSchema.nullable(),
  stop: z.enum(PRACTICE_STOPS).nullable(),
});

export type WrittenPracticeSituation =
  | { page: PracticePage; stop: null }
  | { page: null; stop: PracticeStop };

export type WritePracticeSituationParams = {
  analytics?: AiGenerationContext;
  description: string;
  documents?: readonly string[];
  /** The words that company uses and avoids. */
  houseWords?: HouseWords;
  language: string;
  model?: string;
  /** Set for one of somebody's own, which only they see. */
  own?: { offer: string; reaction: string } | null;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function cleanPage(page: z.infer<typeof writtenPracticePageSchema>): PracticePage {
  return {
    ...page,
    goals: page.goals.map((goal) => toPlainLine(goal)),
    needsAsking: true,
    offer: toPlainLine(page.offer),
    opening: toPlainLine(page.opening),
    person: {
      ...page.person,
      about: toPlainLine(page.person.about),
      name: toPlainLine(page.person.name),
      relation: toPlainLine(page.person.relation),
    },
    secrets: page.secrets.map((secret) => ({
      cues: secret.cues.map((cue) => ({
        moment: toPlainLine(cue.moment),
        reply: toPlainLine(cue.reply),
      })),
      hides: toPlainLine(secret.hides),
      limit: toPlainLine(secret.limit),
    })),
    story: toPlainLine(page.story),
    title: toPlainLine(page.title),
    wants: toPlainLine(page.wants),
    worse: page.worse.map((item) => toPlainLine(item)).filter(Boolean),
  };
}

/** A topic that needs checked wording stops it even when the model also wrote a page. */
function readSituation({ page, stop }: z.infer<typeof schema>): WrittenPracticeSituation {
  return stop === null && page
    ? { page: cleanPage(page), stop: null }
    : { page: null, stop: stop ?? "unclear" };
}

export async function writePracticeSituation({
  analytics,
  description,
  documents = [],
  houseWords,
  language,
  model = defaultModel,
  own = null,
  reasoning,
  useFallback = true,
}: WritePracticeSituationParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    template: selectPromptVariants({
      template: promptTemplate,
      variants: {
        company: !own,
        documents: documents.length > 0,
        houseWords: hasHouseWords(houseWords),
        own: Boolean(own),
      },
    }),
  });

  const userPrompt = formatUntrustedInput({
    ...(documents.length > 0 && { DOCUMENTS: documents.join("\n\n") }),
    DESCRIPTION: description,
    ...toHouseWordsInput(houseWords),
    ...(own && { HOW_THEY_WILL_TAKE_IT: own.reaction, WHAT_THEY_CAN_OFFER: own.offer }),
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("write-practice-situation"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
      ),
    systemPrompt: promptTemplate,
    task: "write-practice-situation",
  });

  failFilteredAnswer(result);

  return {
    data: readSituation(result.output),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
