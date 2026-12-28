import { type GatewayPrices } from "@zoonk/ai/pricing/gateway-prices";
import { type ClassificationSummary, summarizeClassification } from "./classification-metrics";
import {
  audioRunCost,
  estimateCostPer1000Runs,
  getCallsCost,
  getFailedRunsCost,
  getRunCost,
  priceAtProductionTier,
} from "./cost";
import { type RunLatency, outputWait, summarizeRunLatency } from "./eval-tier";
import { average, sum } from "./math";
import { getModelById } from "./models";
import { type OutputEntry, SEAT_TIER, type TaskEvalResults } from "./types";

export type TaskStats = {
  averageInputTokens: number;
  averageOutputTokens: number;
  /** Null when the model has no runs. */
  latency: RunLatency | null;
  costPer1000Runs: number | null;
  /** Only the subscription answered, whose client adds tokens of its own to what the API would bill. */
  pricedOnSeat: boolean;
  runCost: number;
  judgeCost: number;
  extraCost: number;
  classification: ClassificationSummary | null;
};

export function getSpent(stats: Pick<TaskStats, "extraCost" | "judgeCost" | "runCost">): number {
  return stats.runCost + stats.judgeCost + stats.extraCost;
}

function ranOnSeat(run: OutputEntry): boolean {
  return Boolean(run.calls?.some((call) => call.serviceTier === SEAT_TIER));
}

export function getStatsFromResults({
  evalResults,
  prices,
}: {
  evalResults: TaskEvalResults;
  prices: GatewayPrices;
}): TaskStats {
  const model = getModelById(evalResults.modelId);

  if (!model) {
    throw new Error(`Model ${evalResults.modelId} not found`);
  }

  const { failedRuns = [], outputs, results } = evalResults;
  const failedCost = getFailedRunsCost({ failedRuns, prices });

  const audio =
    model.kind === "transcription" || model.kind === "speech"
      ? outputs.map((run) => audioRunCost({ prices, run }))
      : undefined;

  const runCosts =
    audio?.map((run) => run.usd) ?? outputs.map((run) => getRunCost({ model, prices, run }));

  const complete =
    !audio?.some((run) => !run.known) &&
    !failedRuns.some((run) => run.calls?.some((call) => call.costUsd === null));

  const apiRuns = outputs.filter((run) => !ranOnSeat(run));

  const projection =
    model.kind === "generation" ? priceAtProductionTier(evalResults.taskId) : undefined;

  const estimated = projection
    ? {
        failedCost: getFailedRunsCost({ failedRuns, prices, projection }),
        runCosts: (apiRuns.length > 0 ? apiRuns : outputs).map((run) =>
          getRunCost({ model, prices, projection, run }),
        ),
      }
    : { failedCost, runCosts };

  const generated = outputs.length > 0;
  const pricedOnSeat = generated && apiRuns.length === 0;

  return {
    averageInputTokens: average(outputs.map((output) => output.inputTokens)),
    averageOutputTokens: average(outputs.map((output) => output.outputTokens)),
    classification: summarizeClassification(
      results.flatMap((result) => (result.classification ? [result.classification] : [])),
    ),
    costPer1000Runs: generated && complete ? estimateCostPer1000Runs(estimated) : null,
    extraCost: getCallsCost({
      calls: [...outputs, ...failedRuns].flatMap((run) => run.extraCalls ?? []),
      prices,
    }),
    judgeCost: getCallsCost({
      calls: evalResults.scoringCalls ?? results.flatMap((result) => result.judge ?? []),
      prices,
    }),
    latency: summarizeRunLatency(
      outputs.map((output) =>
        outputWait({ modelId: model.gatewayModelId, output, taskId: evalResults.taskId }),
      ),
    ),
    pricedOnSeat,
    runCost: sum(runCosts) + failedCost,
  };
}
