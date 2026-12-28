import { AsyncLocalStorage } from "node:async_hooks";
import { zoonkDefaultProvider } from "@zoonk/ai/gateway";
import { runAtProductionTier as keepProductionTier } from "@zoonk/ai/local-spend/local-tier";
import {
  type ServiceTier,
  type TaskId,
  getOfferedServiceTier,
  taskServiceTier,
} from "@zoonk/ai/provider-options";
import { type LanguageModelMiddleware, wrapProvider } from "ai";
import { summarizeLatency } from "./latency";
import { askSeat, payForClaude } from "./seat-route";
import { type OutputEntry, SEAT_TIER } from "./types";

/**
 * No learner waits on an eval, so a call asks for flex, about half the standard price and a quarter
 * of priority's. A model without flex (Anthropic's, GPT-6.2 Sol) answers at its standard tier. Only
 * a latency sample (`eval:run --latency`) runs at the tier production pays for.
 */
const EVAL_SERVICE_TIER: ServiceTier = "flex";

/**
 * Flex's queue counts against a call's deadline (a `timeout`, which reaches the model as an abort
 * signal), so it failed readings and spread their calls past the cache they share.
 */
function evalTierFor({ abortSignal }: { abortSignal?: AbortSignal }): ServiceTier | undefined {
  return abortSignal ? undefined : EVAL_SERVICE_TIER;
}

/**
 * One run of a case varied little from the next on saved runs, and only a model near the budget
 * needs more cases than this to settle it.
 */
export const LATENCY_SAMPLE = { cases: 10, runs: 1 };

const latencySample = new AsyncLocalStorage<TaskId>();

/** Runs `work` at the task's production tier, so its waits are the learner's. */
export function runAtProductionTier<T>(taskId: TaskId, work: () => Promise<T>): Promise<T> {
  return latencySample.run(taskId, () => keepProductionTier(work));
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
      serviceTier: sampled ? taskServiceTier(sampled) : evalTierFor(params),
    });

    return {
      ...params,
      providerOptions: { ...options, gateway: { ...gateway, ...(serviceTier && { serviceTier }) } },
    };
  },
};

/** The seat's wait isn't the learner's, so a latency sample asks Claude's API. */
const seatMiddleware: LanguageModelMiddleware = {
  wrapGenerate: async (options) =>
    latencySample.getStore() ? options.doGenerate() : askSeat(options),
};

/**
 * Every eval script resolves models by name through this provider. Claude answers on the
 * subscription unless the run pays for its API.
 */
export function routeEvalCalls({ paid = false }: { paid?: boolean } = {}): void {
  if (paid) {
    payForClaude();
  }

  globalThis.AI_SDK_DEFAULT_PROVIDER = wrapProvider({
    languageModelMiddleware: [seatMiddleware, evalTierMiddleware],
    provider: zoonkDefaultProvider,
  });
}

/** The tier production runs a model at for the task. */
export function productionTier({ modelId, taskId }: { modelId: string; taskId: TaskId }) {
  return getOfferedServiceTier({
    chain: [{ model: modelId }],
    serviceTier: taskServiceTier(taskId),
  });
}

type MeasuredTier = "flex" | "priority" | "standard" | typeof SEAT_TIER;

const SPEED: Record<MeasuredTier, number> = { flex: 0, priority: 2, seat: 0, standard: 1 };

function toMeasuredTier(tier: string | undefined): MeasuredTier {
  return tier === "flex" || tier === "priority" || tier === SEAT_TIER ? tier : "standard";
}

/**
 * What a run's wait says about the learner's. The run waits on its slowest call, so it's named by
 * that call's tier. Each call is held against the tier production runs its own model at, since a
 * model with no tiers (Anthropic's, a decision model) answers at standard in production too. The
 * gateway reports no tier for a standard call, and a run saved before calls were recorded ran its
 * model at standard.
 */
export type RunWait = {
  durationMs: number;
  /** "unrecorded" for a sealed comparison slot that kept no calls. */
  tier: MeasuredTier | "unrecorded";
  /** No call ran faster than production runs it, so meeting a budget shows production meets it. */
  provesMeet: boolean;
  /** No call ran slower than production runs it, so missing a budget shows production misses it. */
  provesMiss: boolean;
};

export function isProductionWait(wait: Pick<RunWait, "provesMeet" | "provesMiss">): boolean {
  return wait.provesMeet && wait.provesMiss;
}

export type RunLatency = {
  p50: number;
  p95: number;
  /** Unset when the waits were measured at the tiers production runs at. */
  measuredAt?: RunWait["tier"] | "mixed";
  provesMeet: boolean;
  provesMiss: boolean;
};

/**
 * Waits measured at the production tier are the learner's, so they're used when there are any.
 * Otherwise the waits are another tier's and say so: a slower tier's pass still shows production
 * meets a budget, and a faster tier's miss that it doesn't.
 */
export function summarizeRunLatency(runs: RunWait[]): RunLatency | null {
  if (runs.length === 0) {
    return null;
  }

  const atProduction = runs.filter((run) => isProductionWait(run));

  if (atProduction.length > 0) {
    return {
      ...summarizeLatency(atProduction.map((run) => run.durationMs)),
      provesMeet: true,
      provesMiss: true,
    };
  }

  const tiers = [...new Set(runs.map((run) => run.tier))];

  return {
    ...summarizeLatency(runs.map((run) => run.durationMs)),
    measuredAt: tiers.length === 1 ? tiers[0] : "mixed",
    provesMeet: runs.every((run) => run.provesMeet),
    provesMiss: runs.every((run) => run.provesMiss),
  };
}

export function outputWait({
  modelId,
  output,
  taskId,
}: {
  modelId: string;
  output: Pick<OutputEntry, "calls" | "duration">;
  taskId: TaskId;
}): RunWait {
  const recorded = output.calls?.length ? output.calls : [{ modelId, serviceTier: undefined }];

  const speeds = recorded.map((call) => ({
    production: SPEED[toMeasuredTier(productionTier({ modelId: call.modelId, taskId }))],
    served: SPEED[toMeasuredTier(call.serviceTier)],
  }));

  const slowest = recorded
    .map((call) => toMeasuredTier(call.serviceTier))
    .toSorted((a, b) => SPEED[a] - SPEED[b])[0];

  return {
    durationMs: output.duration,
    provesMeet: speeds.every(({ production, served }) => served <= production),
    provesMiss: speeds.every(({ production, served }) => served >= production),
    tier: slowest ?? "standard",
  };
}
