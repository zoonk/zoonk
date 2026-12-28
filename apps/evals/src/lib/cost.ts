import { addGatewayCharge, findServedPricing, priceCall } from "@zoonk/ai/pricing/call-cost";
import { type GatewayPrices } from "@zoonk/ai/pricing/gateway-prices";
import { type ServiceTier, type TaskId } from "@zoonk/ai/provider-options";
import { productionTier } from "./eval-tier";
import { sum } from "./math";
import { type ModelConfig } from "./models";
import { runsOnSeat } from "./seats/seat-route";
import {
  type FailedRun,
  type ModelCall,
  type OutputEntry,
  SEAT_TIER,
  type TokenUsage,
} from "./types";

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

  if (serviceTier === SEAT_TIER) {
    return 0;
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
export type Projection = (
  call: Pick<ModelCall, "modelId" | "serviceTier">,
) => ServiceTier | typeof SEAT_TIER | undefined;

export function priceAtProductionTier(taskId: TaskId): Projection {
  return ({ modelId }) => productionTier({ modelId, taskId });
}

/**
 * The eval sends a call with a deadline at standard and the rest at flex, so a saved call costs the
 * next run the tier it ran at. One that ran at priority or on a seat may have had a deadline, so it's
 * priced at standard and the forecast stays above what the run pays.
 */
export const priceOnApi: Projection = ({ serviceTier }) =>
  serviceTier === "flex" ? "flex" : undefined;

/** `reasoning` is the level the run's own model thinks at, which decides whether a seat takes it. */
export function priceAtEvalTier({
  modelId,
  reasoning,
}: Parameters<typeof runsOnSeat>[0]): Projection {
  return (call) =>
    runsOnSeat({
      modelId: call.modelId,
      reasoning: call.modelId === modelId ? reasoning : undefined,
    })
      ? SEAT_TIER
      : priceOnApi(call);
}

/**
 * A charge the gateway's credits paid holds the tokens at the served tier and any fees beside them
 * (a search's, say), so a projected call swaps only the tokens' price for the new tier's.
 */
function projectedCallCost({
  call,
  prices,
  projection,
}: {
  call: ModelCall;
  prices: GatewayPrices;
  projection: Projection;
}): number {
  const serviceTier = projection(call);

  if (!call.gatewayCharge?.coversUsage) {
    return getCallCost({ ...call, prices, serviceTier });
  }

  const receipt = getCallCost({ ...call, prices });

  if (serviceTier === call.serviceTier) {
    return receipt;
  }

  const tokens = (tier: string | undefined) =>
    getCallCost({
      modelId: call.modelId,
      prices,
      serviceTier: tier,
      speed: call.speed,
      usage: call.usage,
    });

  return receipt - tokens(call.serviceTier) + tokens(serviceTier);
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
      projection
        ? projectedCallCost({ call, prices, projection })
        : getCallCost({ ...call, prices }),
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

  const reported = getCallCost({
    modelId,
    prices,
    serviceTier: projection?.({ modelId, serviceTier: undefined }),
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
  prices: GatewayPrices;
  projection?: Projection;
}): number {
  return getCallsCost({ calls: failedRuns.flatMap((run) => run.calls ?? []), prices, projection });
}
