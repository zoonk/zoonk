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
import { type MissedGoalNote, checkMissedGoalNotes } from "./_utils/missed-goal-notes";
import { fillRespellingRules } from "./_utils/respelling-rules";
import taskPrompt from "./conversation-feedback.prompt.md";

export type { ConversationTurn } from "./_utils/conversation-transcript";

const basePrompt = `${taskPrompt}\n${regionalFormsPrompt}`;

/**
 * Flash Lite over Luna, which costs less: the learner waits on this after a call. On 10 cases × 2
 * runs (9 Dec 2026), Flash Lite answered in 1.4 s p50 against Luna's 5.0 s, with judge scores of
 * 8.96 and 9.13, at $1.58 and $0.61 per 1k. Haiku 5.5 scored 8.74 but took 9.6 s p50.
 */
const defaultModel = "google/gemini-3.5-flash-lite";
const fallbackModels = ["openai/gpt-6-luna"] as const;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what went well comes before the one fix, a missed goal's note after it, and the kind line last. */
const wentWell = z.array(z.string());
const improve = z.object({ said: z.string(), better: z.string(), why: z.string() }).nullable();
const hardWord = z.object({ word: z.string(), respelling: z.string(), tip: z.string() });
const pronunciation = z.array(hardWord);
const encouragement = z.string();

type WrittenFeedback = Omit<WriteConversationFeedbackSchema, "missedGoals"> & {
  missedGoals?: MissedGoalNote[];
};

/**
 * A note's label is one of the goals the learner missed, so the model can't name another. A call
 * with every goal reached asks for no notes at all.
 */
function buildSchema(missed: readonly string[]): z.ZodType<WrittenFeedback> {
  const [first, ...rest] = missed;

  if (!first) {
    return z.object({ wentWell, improve, pronunciation, encouragement });
  }

  return z.object({
    wentWell,
    improve,
    missedGoals: z.array(
      z.object({
        label: z.enum([first, ...rest]),
        said: z.string().nullable(),
        better: z.string(),
        why: z.string(),
      }),
    ),
    pronunciation,
    encouragement,
  });
}
/* oxlint-enable eslint/sort-keys */

export type WriteConversationFeedbackSchema = {
  encouragement: string;
  improve: z.infer<typeof improve>;
  missedGoals: MissedGoalNote[];
  pronunciation: z.infer<typeof pronunciation>;
  wentWell: string[];
};

export type WriteConversationFeedbackParams = {
  addressForm?: AddressForm;
  scenario: {
    title: string;
    situation: string;
    characterName: string;
    objectives: { description: string; label: string }[];
  };
  level: CefrLevel;
  /** Learner turns are untrusted input. */
  turns: ConversationTurn[];
  objectivesMet: string[];
  targetLanguage: string;
  targetRegion?: string | null;
  learnerLanguage: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatList(values: readonly string[]): string {
  return values.length > 0 ? values.map((value) => `- ${value}`).join("\n") : "none";
}

function formatObjective({ description, label }: { description: string; label: string }) {
  return `"${label}": ${description}`;
}

function listMissedGoals(params: WriteConversationFeedbackParams): string[] {
  const met = new Set(params.objectivesMet);

  return params.scenario.objectives
    .map((objective) => objective.label)
    .filter((label) => !met.has(label));
}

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
    OBJECTIVES:
${formatList(params.scenario.objectives.map((objective) => formatObjective(objective)))}
    OBJECTIVES_MET:
${formatList(params.objectivesMet)}

${formatUntrustedInput({ TRANSCRIPT: transcript })}
  `;
}

/**
 * A text model writes it from the transcript: the voice model that played the character never
 * grades.
 */
export async function writeConversationFeedback(params: WriteConversationFeedbackParams) {
  const { analytics, model = defaultModel, reasoning, useFallback = true } = params;

  const missed = listMissedGoals(params);

  const taskTemplate = fillRespellingRules({
    learnerLanguage: params.learnerLanguage,
    template: basePrompt,
  });

  const systemPrompt = fillPromptLanguages({
    ...params,
    template: selectPromptVariants({
      template: `${taskTemplate}\n${getAddressFormPrompt(params.addressForm)}`,
      variants: { bilingual: !isSameLanguage(params), missedGoals: missed.length > 0 },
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
        output: Output.object({ schema: buildSchema(missed) }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt: `${taskTemplate}\n${addressFormTemplate}`,
    task: "conversation-feedback",
  });

  const { output } = result;

  const data = checkMissedGoalNotes({
    feedback: { ...output, missedGoals: output.missedGoals ?? [] },
    objectives: params.scenario.objectives.map((objective) => objective.label),
    objectivesMet: params.objectivesMet,
    turns: params.turns,
  });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
