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
 * The conversation-objectives chain kept the right goodbye in all 40 call-goodbye runs (19 Dec 2026).
 * Ember 1.1 took 0.77 s p50 and 1.11 s p95 for $0.049/1k. Haiku saved $0.009/1k but its p95 was 2.89 s.
 * On 25 cases (11 Nov 2026), Muse Ember without reasoning got all 25 at 0.9 s p50 and 1.3 s p95 for
 * $0.14/1k; Luna missed a finished TOEFL repetition at 1.8 s p50 and 3.3 s p95 for $0.16/1k. A
 * blind read found 22 ties and 1 Ember win. Ember's default reasoning triples its cost for no gain.
 * Muse Ember 1.1 replaced 1.0 on 9 Dec 2026: on 25 cases it got 98% (1.0 96%) at 1.1 s against
 * 1.5 s p50 and 3.0 s against 14.9 s p95 for $0.12 against $0.17/1k at list price. Haiku 5.5
 * without reasoning got 86% at $0.21/1k on 25 cases × 2 runs (9 Dec 2026).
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
