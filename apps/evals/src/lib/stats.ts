import { type GatewayPrices } from "@zoonk/ai/pricing/gateway-prices";
import { type ClassificationSummary, summarizeClassification } from "./classification-metrics";
import { estimateCostPer1000Runs, getCallsCost, getFailedRunsCost, getRunCost } from "./cost";
import { summarizeLatency } from "./latency";
import { average, sum } from "./math";
import { getModelById } from "./models";
import { type TaskEvalResults } from "./types";

export type TaskStats = {
  averageInputTokens: number;
  averageOutputTokens: number;
  latencyP50: number | null;
  latencyP95: number | null;
  costPer1000Runs: number | null;
  runCost: number;
  judgeCost: number;
  extraCost: number;
  classification: ClassificationSummary | null;
};

export function getSpent(stats: Pick<TaskStats, "extraCost" | "judgeCost" | "runCost">): number {
  return stats.runCost + stats.judgeCost + stats.extraCost;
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

  /**
   * Transcription is billed per minute of audio and speech per second of audio or per character,
   * which token prices cannot express.
   */
  const runCosts =
    model.kind === "transcription" || model.kind === "speech"
      ? []
      : outputs.map((output) => getRunCost({ model, prices, run: output }));

  const projection =
    model.kind === "generation"
      ? { modelId: model.gatewayModelId, taskId: evalResults.taskId }
      : undefined;

  const estimated = projection
    ? {
        failedCost: getFailedRunsCost({ failedRuns, prices, projection }),
        runCosts: outputs.map((run) =>
          getRunCost({ model, prices, projectFor: projection.taskId, run }),
        ),
      }
    : { failedCost, runCosts };

  const latency = summarizeLatency(outputs.map((output) => output.duration));
  const generated = outputs.length > 0;

  return {
    averageInputTokens: average(outputs.map((output) => output.inputTokens)),
    averageOutputTokens: average(outputs.map((output) => output.outputTokens)),
    classification: summarizeClassification(
      results.flatMap((result) => (result.classification ? [result.classification] : [])),
    ),
    costPer1000Runs: generated ? estimateCostPer1000Runs(estimated) : null,
    extraCost: getCallsCost({
      calls: [...outputs, ...failedRuns].flatMap((run) => run.extraCalls ?? []),
      prices,
    }),
    judgeCost: getCallsCost({ calls: results.flatMap((result) => result.judge ?? []), prices }),
    latencyP50: generated ? latency.p50 : null,
    latencyP95: generated ? latency.p95 : null,
    runCost: sum(runCosts) + failedCost,
  };
}
