import "server-only";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { isSameLanguage } from "@zoonk/utils/languages";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import {
  type AddressForm,
  addressFormTemplate,
  getAddressFormPrompt,
} from "../_utils/address-form";
import { fillPromptLanguages, getLanguagePromptContext } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import regionalFormsPrompt from "../_utils/regional-forms.prompt.md";
import {
  type ConversationTurn,
  formatConversationTranscript,
} from "./_utils/conversation-transcript";
import { checkLearnerQuotes } from "./_utils/learner-quotes";
import { fillRespellingRules } from "./_utils/respelling-rules";
import taskPrompt from "./conversation-feedback.prompt.md";

export type { ConversationTurn } from "./_utils/conversation-transcript";

const basePrompt = `${taskPrompt}\n${regionalFormsPrompt}`;

/**
 * Decided by the eval's code checks, which hold every planted mistake, every quote and the line it
 * names. On 22 cases × 2 with the final prompt (24 Dec 2026), Luna passed 196/196 at $1.06/1k and
 * 3.98/13.15 s p50/p95 at flex, inside the 8/18 s budget the learner waits on; Flash Lite passed
 * 187/197 at $3.28/1k and 1.54/2.64 s, its misses all planted mistakes it left out. In comparison
 * conversation-feedback/open-topic-luna, on an earlier prompt, Haiku caught 102/106 planted errors
 * and Flash 3.8 caught 106 but missed the budget at 8.32/26.26 s and $13.33/1k.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what came across comes before the corrections, and the count of understood answers comes last, after every sentence was read. */
const occurrence = z.object({ line: z.int(), said: z.string(), better: z.string() });

const schema = z.object({
  communication: z.string(),
  strength: z.string().nullable(),
  corrections: z.array(z.object({ why: z.string(), occurrences: z.array(occurrence) })),
  pronunciation: z.array(
    z.object({ heard: z.string(), word: z.string(), respelling: z.string(), tip: z.string() }),
  ),
  understood: z.int().min(0),
});
/* oxlint-enable eslint/sort-keys */

export type WriteConversationFeedbackSchema = z.infer<typeof schema>;

export type WriteConversationFeedbackParams = {
  addressForm?: AddressForm;
  scenario: { title: string; situation: string; characterName: string };
  level: CefrLevel;
  /** Learner turns are untrusted input. */
  turns: ConversationTurn[];
  targetLanguage: string;
  targetRegion?: string | null;
  learnerLanguage: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function buildUserPrompt(params: WriteConversationFeedbackParams): string {
  const languages = getLanguagePromptContext({
    targetLanguage: params.targetLanguage,
    targetRegion: params.targetRegion,
    userLanguage: params.learnerLanguage,
  });

  const transcript = formatConversationTranscript({
    labels: { character: "CHARACTER", learner: "LEARNER" },
    turns: params.turns,
  });

  return `
    TARGET_LANGUAGE: ${languages.targetLanguageName}
    LEARNER_LANGUAGE: ${languages.userLanguageName}
    LEVEL: ${params.level}
    CALL_TITLE: ${params.scenario.title}
    SITUATION: ${params.scenario.situation}
    CHARACTER_NAME: ${params.scenario.characterName}

${formatUntrustedInput({ TRANSCRIPT: transcript })}
  `;
}

/**
 * A text model writes it from the transcript: the voice model that played the character never
 * grades. Every quote of the learner's is checked against what they said before it's shown.
 */
export async function writeConversationFeedback(params: WriteConversationFeedbackParams) {
  const { analytics, model = defaultModel, reasoning, useFallback = true } = params;

  const taskTemplate = fillRespellingRules({
    learnerLanguage: params.learnerLanguage,
    template: basePrompt,
  });

  const systemPrompt = fillPromptLanguages({
    ...params,
    template: selectPromptVariants({
      template: `${taskTemplate}\n${getAddressFormPrompt(params.addressForm)}`,
      variants: { bilingual: !isSameLanguage(params) },
    }),
  });

  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("conversation-feedback"),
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
    systemPrompt: `${taskTemplate}\n${addressFormTemplate}`,
    task: "conversation-feedback",
  });

  const data = checkLearnerQuotes({ review: result.output, turns: params.turns });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
