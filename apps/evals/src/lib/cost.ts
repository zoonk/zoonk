import { addGatewayCharge, findServedPricing, priceCall } from "@zoonk/ai/pricing/call-cost";
import { type GatewayPrices } from "@zoonk/ai/pricing/gateway-prices";
import { type ServiceTier, type TaskId } from "@zoonk/ai/provider-options";
import { productionTier } from "./eval-tier";
import { sum } from "./math";
import { type ModelConfig } from "./models";
import { type FailedRun, type ModelCall, type OutputEntry, type TokenUsage } from "./types";

const RUNS_PER_COST_ESTIMATE = 1000;

/** A failed run leaves no output, so what it cost is spread over the runs that left one. */
export function estimateCostPer1000Runs({
  failedCost,
  runCosts,
}: {
  failedCost: number;
  runCosts: number[];
}): number {
  if (runCosts.length === 0) {
    return 0;
  }

  return ((sum(runCosts) + failedCost) / runCosts.length) * RUNS_PER_COST_ESTIMATE;
}

/**
 * OpenAI's Batch API bills half the standard rate, cached input included (pricing page, 10 Dec
 * 2026). The gateway's list carries a batch price for only some models, and batch calls go to
 * OpenAI directly, so no gateway charge applies.
 */
const OPENAI_BATCH_PRICE_SCALE = 0.5;

/**
 * A call the gateway's credits paid for costs what it debited. Otherwise an unknown model price
 * throws, so missing pricing cannot make a model look free.
 */
export function getCallCost({
  costUsd,
  gatewayCharge,
  modelId,
  prices,
  serviceTier,
  speed,
  usage,
}: Omit<ModelCall, "usage"> & { prices: GatewayPrices; usage: TokenUsage }): number {
  if (costUsd !== undefined) {
    return costUsd ?? 0;
  }

  if (serviceTier === "batch") {
    return OPENAI_BATCH_PRICE_SCALE * getCallCost({ modelId, prices, usage });
  }

  const pricing = findServedPricing({
    findPricing: (model) => prices.models[model],
    model: modelId,
    speed,
  });

  const cost = addGatewayCharge({
    charge: gatewayCharge,
    usageUsd: pricing && priceCall({ pricing, serviceTier, usage }),
  });

  if (cost === undefined) {
    throw new Error(`No gateway price for ${modelId}. Run pnpm --filter @zoonk/ai prices:refresh.`);
  }

  return cost;
}

/**
 * Prices a run's calls at a tier other than the one they ran at, as each call's model offers it:
 * production's for what the task costs a learner, the eval's for what the next eval run costs.
 * Calls the eval made around the task, gateway fees and scoring keep their receipts.
 */
export type Projection = (modelId: string) => ServiceTier | undefined;

export function priceAtProductionTier(taskId: TaskId): Projection {
  return (modelId) => productionTier({ modelId, taskId });
}

/**
 * A charge the gateway's credits paid holds the served tier's price for the tokens, so a projected
 * call prices its tokens again and keeps only a fee charged beside our own key.
 */
function project(call: ModelCall, projection: Projection): ModelCall {
  return {
    ...call,
    gatewayCharge: call.gatewayCharge?.coversUsage ? undefined : call.gatewayCharge,
    serviceTier: projection(call.modelId),
  };
}

export function getCallsCost({
  calls,
  prices,
  projection,
}: {
  calls: ModelCall[];
  prices: GatewayPrices;
  projection?: Projection;
}): number {
  return sum(
    calls.map((call) =>
      getCallCost({ ...(projection ? project(call, projection) : call), prices }),
    ),
  );
}

/** Before audio calls were metered, only the kept voice clip recorded its cost. */
export function audioRunCost({ run, prices }: { run: OutputEntry; prices: GatewayPrices }) {
  const calls = run.calls ?? [];
  const metered = getCallsCost({ calls, prices });
  const reported = calls.filter((call) => call.costUsd !== undefined);

  if (reported.length > 0) {
    return { known: reported.every((call) => call.costUsd !== null), usd: metered };
  }

  const { costUsd } = JSON.parse(run.output) as { costUsd?: number | null };
  return { known: typeof costUsd === "number", usd: metered + (costUsd ?? 0) };
}

/**
 * Every call a run made. The meter sees only text calls through the default provider, so a model
 * it didn't see (an image, speech, a decision) is priced from the usage its task reported.
 */
export function getRunCost({
  model,
  prices,
  projection,
  run,
}: {
  model: Pick<ModelConfig, "gatewayModelId">;
  prices: GatewayPrices;
  projection?: Projection;
  run: TokenUsage & { calls?: ModelCall[] };
}): number {
  const modelId = model.gatewayModelId;

  const reported = getCallCost({ modelId, prices, serviceTier: projection?.(modelId), usage: run });

  if (!run.calls) {
    return reported;
  }

  const metered = getCallsCost({ calls: run.calls, prices, projection });
  const sawModel = run.calls.some((call) => call.modelId === model.gatewayModelId);

  return sawModel ? metered : metered + reported;
}

export function getFailedRunsCost({
  failedRuns = [],
  prices,
  projection,
}: {
  failedRuns?: FailedRun[];
  prices: GatewayPrices;
  projection?: Projection;
}): number {
  return getCallsCost({ calls: failedRuns.flatMap((run) => run.calls ?? []), prices, projection });
}
