import "server-only";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import { normalizeMindMapRequest, mindMapRequestSchema as schema } from "./mind-map-request-schema";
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

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("mind-map-request"),
    systemPrompt,
    task: "mind-map-request",
    useFallback,
    userPrompt,
  });

  return {
    data: normalizeMindMapRequest(result.output),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
