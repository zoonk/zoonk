import "server-only";
import { Output, generateText } from "ai";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { NEUTRAL_ADDRESS_PROMPT } from "../_utils/address-form";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { type MemoryFactText, formatMemoryFactList } from "./memory-facts";
import { memoryInsightOutputSchema } from "./memory-insight-rules";
import taskPrompt from "./memory-insight.prompt.md";

const systemPrompt = `${taskPrompt}\n${NEUTRAL_ADDRESS_PROMPT}`;

/**
 * One short call per active learner per day, so the cheapest capable model. On 15 cases × 2 runs
 * (9 Dec 2026), Luna labeled 29 of 30 right at $0.20 per 1k and Haiku 5.5 30 at $0.32.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.8-flash"] as const;

export type MemoryInsightParams = {
  language: string;
  goal: string;
  /** Recent activity as code measured it; the model reads numbers, it doesn't compute them. */
  signals: string;
  facts: readonly MemoryFactText[];
  recentInsights: readonly string[];
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatList(items: readonly string[]): string {
  return items.length === 0
    ? "none"
    : items.map((item, index) => `${index + 1}. ${item}`).join("\n");
}

function buildUserPrompt(params: MemoryInsightParams): string {
  return [
    `LANGUAGE: ${getPromptLanguageName({ language: params.language })}`,
    `SIGNALS:\n${params.signals}`,
    formatUntrustedInput({
      FACTS: formatMemoryFactList(params.facts),
      GOAL: params.goal,
      RECENT_INSIGHTS: formatList(params.recentInsights),
    }),
  ].join("\n\n");
}

/** `none` when nothing is strong and new enough; `toMemoryInsight` checks what it says. */
export async function generateMemoryInsight(params: MemoryInsightParams) {
  const { analytics, model = defaultModel, reasoning, useFallback = true } = params;
  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("memory-insight"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: memoryInsightOutputSchema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt,
    task: "memory-insight",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
