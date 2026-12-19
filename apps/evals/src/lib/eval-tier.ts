import { AsyncLocalStorage } from "node:async_hooks";
import { zoonkDefaultProvider } from "@zoonk/ai/gateway";
import {
  type ServiceTier,
  type TaskId,
  getOfferedServiceTier,
  taskServiceTier,
} from "@zoonk/ai/provider-options";
import { type LanguageModelMiddleware, wrapProvider } from "ai";
import { summarizeLatency } from "./latency";
import { type ModelCall, type OutputEntry } from "./types";

/**
 * No learner waits on an eval, so every call asks for flex, about half the standard price and a
 * quarter of priority's. A model without flex (Anthropic's, GPT-6.2 Sol) answers at its standard
 * tier. Only a latency sample (`eval:run --latency`) runs at the tier production pays for.
 */
const EVAL_SERVICE_TIER: ServiceTier = "flex";

const latencySample = new AsyncLocalStorage<TaskId>();

/** Runs `work` at the task's production tier, so its waits are the learner's. */
export function runAtProductionTier<T>(taskId: TaskId, work: () => Promise<T>): Promise<T> {
  return latencySample.run(taskId, work);
}

function chainOf(modelId: string, fallbackModels: unknown) {
  const fallbacks = Array.isArray(fallbackModels)
    ? fallbackModels.filter((model): model is string => typeof model === "string")
    : [];

  return [modelId, ...fallbacks].map((model) => ({ model }));
}

/**
 * Tasks pick their production tier themselves, a nested one included, so the tier is set where
 * every eval call passes on its way to the gateway. A latency sample gives its nested calls the
 * task's tier too, as they run in the same wait.
 */
const evalTierMiddleware: LanguageModelMiddleware = {
  transformParams: async ({ model, params }) => {
    const options = params.providerOptions ?? {};
    const { serviceTier: _production, ...gateway } = options.gateway ?? {};

    const sampled = latencySample.getStore();

    const serviceTier = getOfferedServiceTier({
      chain: chainOf(model.modelId, gateway.models),
      serviceTier: sampled ? taskServiceTier(sampled) : EVAL_SERVICE_TIER,
    });

    return {
      ...params,
      providerOptions: { ...options, gateway: { ...gateway, ...(serviceTier && { serviceTier }) } },
    };
  },
};

/** Every eval script resolves models by name through this provider. */
export function routeEvalCalls(): void {
  globalThis.AI_SDK_DEFAULT_PROVIDER = wrapProvider({
    languageModelMiddleware: evalTierMiddleware,
    provider: zoonkDefaultProvider,
  });
}

/** The tier the eval runs a model at. */
export function evalTier(modelId: string): ServiceTier | undefined {
  return getOfferedServiceTier({ chain: [{ model: modelId }], serviceTier: EVAL_SERVICE_TIER });
}

/** The tier production runs a model at for the task. */
export function productionTier({ modelId, taskId }: { modelId: string; taskId: TaskId }) {
  return getOfferedServiceTier({
    chain: [{ model: modelId }],
    serviceTier: taskServiceTier(taskId),
  });
}

export type MeasuredTier = "flex" | "priority" | "standard";

const SPEED: Record<MeasuredTier, number> = { flex: 0, priority: 2, standard: 1 };

function toMeasuredTier(tier: string | undefined): MeasuredTier {
  return tier === "flex" || tier === "priority" ? tier : "standard";
}

/**
 * A run waits on its slowest call, so a single flex call makes it a flex wait. The gateway reports
 * no tier for a standard call, and outputs saved before calls were recorded ran at standard.
 */
export function measuredTier(calls: Pick<ModelCall, "serviceTier">[] | undefined): MeasuredTier {
  const tiers = (calls ?? []).map((call) => toMeasuredTier(call.serviceTier));
  return tiers.toSorted((a, b) => SPEED[a] - SPEED[b])[0] ?? "standard";
}

export type RunLatency = {
  p50: number;
  p95: number;
  /** Unset when the waits were measured at the tier production runs the model at. */
  measuredAt?: MeasuredTier | "mixed";
  /** Whether a run at this tier meeting a budget shows the production run meets it too, and so for a miss. */
  provesMeet: boolean;
  provesMiss: boolean;
};

/**
 * Waits measured at the production tier are the learner's, so they're used when there are any.
 * Otherwise the waits are a different tier's and say so: a slower tier's pass still shows the
 * production run meets a budget, and a faster tier's miss that it doesn't.
 */
export function summarizeRunLatency({
  production,
  runs,
}: {
  production: ServiceTier | undefined;
  runs: { durationMs: number; tier: MeasuredTier }[];
}): RunLatency | null {
  if (runs.length === 0) {
    return null;
  }

  const target = toMeasuredTier(production);
  const atProduction = runs.filter((run) => run.tier === target);

  if (atProduction.length > 0) {
    return {
      ...summarizeLatency(atProduction.map((run) => run.durationMs)),
      provesMeet: true,
      provesMiss: true,
    };
  }

  const speeds = runs.map((run) => SPEED[run.tier]);
  const tiers = [...new Set(runs.map((run) => run.tier))];

  return {
    ...summarizeLatency(runs.map((run) => run.durationMs)),
    measuredAt: tiers.length === 1 ? tiers[0] : "mixed",
    provesMeet: Math.max(...speeds) <= SPEED[target],
    provesMiss: Math.min(...speeds) >= SPEED[target],
  };
}

export function outputLatency(output: Pick<OutputEntry, "calls" | "duration">) {
  return { durationMs: output.duration, tier: measuredTier(output.calls) };
}
