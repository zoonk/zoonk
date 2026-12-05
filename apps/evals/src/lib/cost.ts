import { addGatewayCharge, findServedPricing, priceCall } from "@zoonk/ai/pricing/call-cost";
import { type GatewayPrices } from "@zoonk/ai/pricing/gateway-prices";
import { sum } from "./math";
import { type ModelConfig } from "./models";
import { type FailedRun, type ModelCall, type TokenUsage } from "./types";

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
 * A call the gateway's credits paid for costs what it debited. Otherwise an unknown model price
 * throws, so missing pricing cannot make a model look free.
 */
export function getCallCost({
  gatewayCharge,
  modelId,
  prices,
  serviceTier,
  speed,
  usage,
}: Omit<ModelCall, "usage"> & { prices: GatewayPrices; usage: TokenUsage }): number {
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

export function getCallsCost({
  calls,
  prices,
}: {
  calls: ModelCall[];
  prices: GatewayPrices;
}): number {
  return sum(calls.map((call) => getCallCost({ ...call, prices })));
}

/**
 * Every call a run made. The meter sees only text calls through the default provider, so a model
 * it didn't see (an image, speech, a decision) is priced from the usage its task reported.
 */
export function getRunCost({
  model,
  prices,
  run,
}: {
  model: Pick<ModelConfig, "gatewayModelId">;
  prices: GatewayPrices;
  run: TokenUsage & { calls?: ModelCall[] };
}): number {
  const reported = getCallCost({ modelId: model.gatewayModelId, prices, usage: run });

  if (!run.calls) {
    return reported;
  }

  const metered = getCallsCost({ calls: run.calls, prices });
  const sawModel = run.calls.some((call) => call.modelId === model.gatewayModelId);

  return sawModel ? metered : metered + reported;
}

export function getFailedRunsCost({
  failedRuns = [],
  prices,
}: {
  failedRuns?: FailedRun[];
  prices: GatewayPrices;
}): number {
  return getCallsCost({ calls: failedRuns.flatMap((run) => run.calls ?? []), prices });
}
