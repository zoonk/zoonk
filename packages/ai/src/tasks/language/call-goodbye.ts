import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import {
  type ConversationTurn,
  formatConversationTranscript,
} from "./_utils/conversation-transcript";
import systemPrompt from "./call-goodbye.prompt.md";

/**
 * This chain kept the right goodbye in all 40 call-goodbye runs (19 Dec 2026).
 * Ember 1.1 took 0.77 s p50 and 1.11 s p95 for $0.049/1k. Haiku saved $0.009/1k but its p95 was 2.89 s.
 */
const defaultModel = "meta/muse-ember-1.1";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6-luna", "google/gemini-3.5-flash-lite"] as const;

const schema = z.object({ goodbye: z.boolean() });
export type CallGoodbyeParams = {
  /** Learner turns are untrusted input. */
  turns: ConversationTurn[];
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

export async function checkCallGoodbye(params: CallGoodbyeParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    useFallback = true,
  } = params;

  const transcript = formatConversationTranscript({
    labels: { character: "CHARACTER", learner: "LEARNER" },
    turns: params.turns,
  });

  const userPrompt = formatUntrustedInput({ TRANSCRIPT: transcript });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("call-goodbye"),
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
    task: "call-goodbye",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
