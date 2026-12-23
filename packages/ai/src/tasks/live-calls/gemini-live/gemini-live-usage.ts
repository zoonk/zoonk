import "server-only";
import { type AiGenerationContext } from "../../../provenance/ai-generation-event";
import { captureAiGeneration } from "../../../provenance/ai-generation-sink";
import { LIVE_CONVERSATION_PROMPT_VERSION } from "../../language/live-conversation-instructions";
import { GEMINI_LIVE_MODEL } from "./gemini-live-model";

const MICROS_PER_USD = 1_000_000;

/**
 * Google reports a call's tokens only to the app on it, whose word is a claim, so the cost is core's
 * own estimate from the time the call was live.
 */
export async function recordGeminiLiveUsage({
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
      model: GEMINI_LIVE_MODEL,
      promptVersion: LIVE_CONVERSATION_PROMPT_VERSION,
      provider: "google",
      requestedModel: GEMINI_LIVE_MODEL,
      runId,
      usage: {},
    },
    task: "live-conversation",
  });
}
