import "server-only";
import { Output, generateText } from "ai";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, chooseServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { mindMapRequestSchema as schema, normalizeMindMapRequest } from "./mind-map-request-schema";
import systemPrompt from "./mind-map-request.prompt.md";

/**
 * The person waits on this call before anything is drawn, so a fast model at minimal reasoning,
 * as for the library's search terms; its eval holds the personal-vs-topic privacy cases.
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "minimal";
const fallbackModels = ["anthropic/claude-haiku-5.5", "google/gemini-3.8-flash"] as const;

export type MindMapRequestParams = {
  analytics?: AiGenerationContext;
  language: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  words: string;
};

/** Reads a learner's words: they reach only this call and the private map made from them. */
export async function readMindMapRequest({
  analytics,
  language,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
  words,
}: MindMapRequestParams) {
  const userPrompt = [
    `LANGUAGE: ${getPromptLanguageName({ language })}`,
    formatUntrustedInput({ WORDS: words }),
  ].join("\n\n");

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: chooseServiceTier({ wait: "learner" }),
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
    systemPrompt,
    task: "mind-map-request",
  });

  return {
    data: normalizeMindMapRequest(result.output),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
