import "server-only";
import { type AiGenerationContext } from "../../../provenance/ai-generation-event";
import { type AiGeneration } from "../../../provenance/ai-generation-sink";
import { type LiveCallPurpose, getLiveCallTask } from "../live-call-purpose";
import { GPT_REALTIME_MODEL } from "./gpt-realtime-model";

const MICROS_PER_USD = 1_000_000;

/**
 * OpenAI reports a call's tokens only to the app on it, whose word is a claim, so the cost is core's
 * own estimate from the time the call was live. A changed browser can spend more than that, and the
 * difference is ours.
 */
export function describeGptRealtimeUsage({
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
      model: GPT_REALTIME_MODEL,
      promptVersion,
      provider: "openai",
      requestedModel: GPT_REALTIME_MODEL,
      runId,
      usage: {},
    },
    task,
  };
}
