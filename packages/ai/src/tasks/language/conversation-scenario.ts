import "server-only";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { isSameLanguage } from "@zoonk/utils/languages";
import { Output, generateText } from "ai";
import { type z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { formatLocalContext } from "../_utils/language-context";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type CallHints, callHints, scenarioSchema } from "./_utils/scenario-schema";
import promptTemplate from "./conversation-scenario.prompt.md";

/**
 * Cached per chapter, level and country and shared, so it runs rarely. On 15 cases (11 Nov 2026), Luna
 * scored 9.34 at $1.63/1k and Muse Ember 9.24 at $3.74/1k (it reasons longer); Ember won a blind
 * read 12 to 1 against Flash Lite (8.60), whose phone calls asked for a table and the bill.
 * Muse Ember 1.1 replaced 1.0 on 9 Dec 2026: 8.71 against 8.54 on 18 cases for $3.58 against
 * $4.05/1k at list price. Haiku 5.5 scored 8.30 at $1.66/1k on the 18 cases × 2 runs (9 Dec 2026),
 * below Luna's 9.34.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["meta/muse-ember-1.1", "google/gemini-3.5-flash-lite"] as const;

export type GenerateConversationScenarioSchema = Omit<z.infer<typeof scenarioSchema>, "hints"> &
  CallHints;

type ScenarioSource =
  | { situation: string }
  | { canDo: string[]; unitDescription: string; unitTitle: string };

export type GenerateConversationScenarioParams = ScenarioSource & {
  level: CefrLevel;
  targetLanguage: string;
  /** The learner's country when lessons don't teach its variety: the call is set there instead. */
  targetRegion?: string | null;
  learnerLanguage: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function buildSystemPrompt(params: GenerateConversationScenarioParams): string {
  const template = selectPromptVariants({
    template: promptTemplate,
    variants: {
      bilingual: !isSameLanguage(params),
      chosenCountry: Boolean(params.targetRegion),
      languagePlace: !params.targetRegion,
      personal: "situation" in params,
    },
  });

  return fillPromptLanguages({ ...params, template });
}

function buildUserPrompt(params: GenerateConversationScenarioParams): string {
  const topic =
    "situation" in params
      ? `SITUATION: ${JSON.stringify(params.situation)}`
      : `UNIT_TITLE: ${params.unitTitle}
    UNIT_DESCRIPTION: ${params.unitDescription}
    UNIT_CAN_DO:
${params.canDo.map((item) => `- ${item}`).join("\n")}`;

  return `
    LEVEL: ${params.level}
    ${topic}

${formatLocalContext({ country: params.targetRegion ?? null, language: params.targetLanguage, register: false, shared: false })}
  `;
}

export async function generateConversationScenario(params: GenerateConversationScenarioParams) {
  const { analytics, model = defaultModel, reasoning, useFallback = true } = params;
  const systemPrompt = buildSystemPrompt(params);
  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("conversation-scenario"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: scenarioSchema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: !("situation" in params) && analytics?.contentScope === "shared",
    systemPrompt,
    task: "conversation-scenario",
  });

  const data: GenerateConversationScenarioSchema = {
    ...result.output,
    ...callHints(result.output.hints),
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
