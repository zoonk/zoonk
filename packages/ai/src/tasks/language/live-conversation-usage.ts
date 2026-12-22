import "server-only";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { captureAiGeneration } from "../../provenance/ai-generation-sink";
import { LIVE_CONVERSATION_PROMPT_VERSION } from "./live-conversation-instructions";
import { LIVE_CONVERSATION_MODEL } from "./live-conversation-models";

const MICROS_PER_USD = 1_000_000;

/**
 * Google reports a call's tokens only to the app on it, whose word is a claim, so the cost is core's
 * own estimate from the time the call was live.
 */
export async function recordLiveConversationUsage({
  analytics,
  costMicros,
  runId,
}: {
  analytics?: AiGenerationContext;
  costMicros: number;
  runId: string;
}): Promise<void> {
  await captureAiGeneration({
    context: analytics,
    provenance: {
      costUsd: costMicros / MICROS_PER_USD,
      generatedAt: new Date().toISOString(),
      latencyMs: 0,
      model: LIVE_CONVERSATION_MODEL,
      promptVersion: LIVE_CONVERSATION_PROMPT_VERSION,
      provider: "google",
      requestedModel: LIVE_CONVERSATION_MODEL,
      runId,
      usage: {},
    },
    task: "live-conversation",
  });
}
