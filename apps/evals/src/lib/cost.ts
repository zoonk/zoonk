import { addGatewayCharge, findServedPricing, priceCall } from "@zoonk/ai/pricing/call-cost";
import { type GatewayPrices } from "@zoonk/ai/pricing/gateway-prices";
import { type TaskId, getOfferedServiceTier, taskServiceTier } from "@zoonk/ai/provider-options";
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

/** Only the candidate changes tier. Extra calls, gateway fees and historical spend keep their receipts. */
export function projectedTier({ modelId, taskId }: { modelId: string; taskId: TaskId }) {
  return getOfferedServiceTier({
    chain: [{ model: modelId }],
    serviceTier: taskServiceTier(taskId),
  });
}

type Projection = { modelId: string; taskId: TaskId };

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
      getCallCost({
        ...call,
        prices,
        serviceTier:
          projection?.modelId === call.modelId ? projectedTier(projection) : call.serviceTier,
      }),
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
  projectFor,
  run,
}: {
  model: Pick<ModelConfig, "gatewayModelId">;
  prices: GatewayPrices;
  projectFor?: TaskId;
  run: TokenUsage & { calls?: ModelCall[] };
}): number {
  const modelId = model.gatewayModelId;
  const projection = projectFor && { modelId, taskId: projectFor };

  const reported = getCallCost({
    modelId,
    prices,
    serviceTier: projection && projectedTier(projection),
    usage: run,
  });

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
  projection?: Projection;
  prices: GatewayPrices;
}): number {
  return getCallsCost({ calls: failedRuns.flatMap((run) => run.calls ?? []), prices, projection });
}
