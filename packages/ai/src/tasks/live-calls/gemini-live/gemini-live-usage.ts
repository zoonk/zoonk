import "server-only";
import { type AiGenerationContext } from "../../../provenance/ai-generation-event";
import { type AiGeneration } from "../../../provenance/ai-generation-sink";
import { type LiveCallPurpose, getLiveCallTask } from "../live-call-purpose";
import { GEMINI_LIVE_MODEL } from "./gemini-live-model";

const MICROS_PER_USD = 1_000_000;

/**
 * Google reports a call's tokens only to the app on it, whose word is a claim, so the cost is core's
 * own estimate from the time the call was live.
 */
export function describeGeminiLiveUsage({
  analytics,
  costMicros,
  purpose,
  runId,
}: {
  analytics?: AiGenerationContext;
  costMicros: number;
  purpose: LiveCallPurpose;
  runId: string;
}): AiGeneration {
  const { promptVersion, task } = getLiveCallTask(purpose);

  return {
    context: analytics,
    provenance: {
      costUsd: costMicros / MICROS_PER_USD,
      generatedAt: new Date().toISOString(),
      latencyMs: 0,
      model: GEMINI_LIVE_MODEL,
      promptVersion,
      provider: "google",
      requestedModel: GEMINI_LIVE_MODEL,
      runId,
      usage: {},
    },
    task,
  };
}
