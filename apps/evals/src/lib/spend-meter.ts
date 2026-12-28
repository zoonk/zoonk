import { AsyncLocalStorage } from "node:async_hooks";
import { isNativeEvaluationModel } from "@zoonk/ai/evaluate/evaluation-models";
import { registerAiGenerationSink } from "@zoonk/ai/provenance/ai-generation-sink";
import { type BilledCall, meterBilledCalls } from "@zoonk/ai/provenance/billed-calls";
import { describeStep } from "@zoonk/ai/provenance/task-provenance";
import { type Reasoning } from "@zoonk/ai/provider-options";
import { registerTelemetry } from "ai";
import { type ModelConfig } from "./models";
import { type ModelCall, SEAT_TIER, toModelCall } from "./types";

const calls: (ModelCall | BilledCall[])[] = [];

type Attempt = {
  calls: ModelCall[];
  generation?: { billed: BilledCall[]; modelId: string; levels: Set<Reasoning> };
};

const attempt = new AsyncLocalStorage<Attempt>();
let registered = false;

export function meterAttempt<T>(current: Attempt, work: () => Promise<T>): Promise<T> {
  meterModelCalls();
  const { generation } = current;

  if (!generation) {
    return attempt.run(current, work);
  }

  // The middleware sees text decisions before parsing can fail, and calls can finish after a run throws.
  calls.push(generation.billed);
  return attempt.run(current, () => meterBilledCalls(generation.billed, work));
}

function recordAudioCost({ costUsd, model }: { costUsd?: number; model: string }) {
  recordCalls([
    { costUsd: costUsd ?? null, modelId: model, usage: { inputTokens: 0, outputTokens: 0 } },
  ]);
}

/**
 * A model call is billed once the model answers, even when the answer then fails its schema or a
 * task's checks, or the task retries it, so no saved output or score carries every call a run pays.
 */
export function meterModelCalls(): void {
  if (registered) {
    return;
  }

  registered = true;

  registerAiGenerationSink("eval-audio", ({ provenance, task }) => {
    if (task === "language-audio" || task === "transcribe-speech") {
      recordAudioCost(provenance);
    }
  });

  registerTelemetry({
    experimental_onDecisionModelCallEnd: ({ modelId, usage }) => {
      if (attempt.getStore()?.generation && !isNativeEvaluationModel(modelId)) {
        return;
      }

      recordCalls([
        {
          modelId,
          usage: { inputTokens: usage?.inputTokens ?? 0, outputTokens: usage?.outputTokens ?? 0 },
        },
      ]);
    },
    /** `modelId` is the response's, which through the gateway is the provider's own id. */
    onLanguageModelCallEnd: ({ modelId, provider, providerMetadata, usage }) => {
      if (attempt.getStore()?.generation || providerMetadata?.[SEAT_TIER]) {
        return;
      }

      const step = { model: { modelId, provider }, providerMetadata, response: { modelId }, usage };
      recordCalls([toModelCall(describeStep(step))]);
    },
    onLanguageModelCallStart: ({ modelId, reasoning }) => {
      const generation = attempt.getStore()?.generation;

      if (generation?.modelId === modelId) {
        generation.levels.add(reasoning ?? "provider-default");
      }
    },
  });
}

/** The calls an answer took, free where a subscription gave it. */
export function getAnswerCalls({
  steps,
}: {
  steps: Parameters<typeof describeStep>[0][];
}): ModelCall[] {
  return steps.map((step) => {
    const call = toModelCall(describeStep(step));
    return step.providerMetadata?.[SEAT_TIER] ? { ...call, serviceTier: SEAT_TIER } : call;
  });
}

export function getMeteredCalls(start = 0): ModelCall[] {
  return calls
    .slice(start)
    .flatMap((entry) => (Array.isArray(entry) ? entry.map((call) => toModelCall(call)) : entry));
}

/** Calls from anything that runs alongside `work` count as its own. */
export async function meterWork<T>(
  work: () => Promise<T>,
): Promise<{ calls: ModelCall[]; result: T }> {
  const start = calls.length;
  const result = await work();

  return { calls: getMeteredCalls(start), result };
}

/** AI SDK telemetry doesn't see image or GPT-Live calls, so a run records the outputs they wrote. */
export function isPricedFromOutputs(kind: ModelConfig["kind"]): boolean {
  return kind === "image" || kind === "realtime";
}

export function recordCalls(newCalls: ModelCall[]): void {
  calls.push(...newCalls);
  attempt.getStore()?.calls.push(...newCalls);
}
