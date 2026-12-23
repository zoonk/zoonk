import "server-only";
import { computeCallCostUsd } from "../../../pricing/call-cost";
import { type AiGenerationContext } from "../../../provenance/ai-generation-event";
import { type AiGeneration } from "../../../provenance/ai-generation-sink";
import { type LiveCallPurpose, getLiveCallTask } from "../live-call-purpose";
import { GPT_LIVE_MODEL } from "./gpt-live-model";

/** GPT-Live bills the session per second, silence included, and at least 15 seconds. */
const LEAST_BILLED_SECONDS = 15;

export function describeGptLiveUsage({
  analytics,
  purpose,
  runId,
  seconds,
}: {
  analytics?: AiGenerationContext;
  purpose: LiveCallPurpose;
  runId: string;
  seconds: number;
}): AiGeneration {
  const { promptVersion, task } = getLiveCallTask(purpose);
  const usage = { audioSeconds: Math.max(LEAST_BILLED_SECONDS, seconds) };

  return {
    context: analytics,
    provenance: {
      costUsd: computeCallCostUsd({ model: GPT_LIVE_MODEL, usage }),
      generatedAt: new Date().toISOString(),
      latencyMs: 0,
      model: GPT_LIVE_MODEL,
      promptVersion,
      provider: "openai",
      requestedModel: GPT_LIVE_MODEL,
      runId,
      usage,
    },
    task,
  };
}
