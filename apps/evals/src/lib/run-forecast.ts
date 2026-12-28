import { type GatewayPrices } from "@zoonk/ai/pricing/gateway-prices";
import { plural } from "./comparisons/words";
import {
  type Projection,
  audioRunCost,
  getCallCost,
  getCallsCost,
  getRunCost,
  priceAtEvalTier,
  priceAtProductionTier,
  priceOnApi,
} from "./cost";
import { loadScores, outputsToScore } from "./eval-runner";
import { formatDollars } from "./format";
import { average, sum } from "./math";
import { type ModelConfig } from "./models";
import { runsToGenerate } from "./output-generator";
import { getAllOutputsForTask } from "./output-loader";
import { runsOnSeat } from "./seats/seat-route";
import { getBaseTestCaseId, getTestCaseRunId, pricingRuns } from "./test-case-runs";
import { type ModelCall, type OutputEntry, type RegisteredTask } from "./types";

type Price = { basis: string; usd: number } | null;

export type ModelForecast = {
  generate: number;
  judge: number;
  judgment: Price;
  modelId: string;
  run: Price;
};

function tryPrice(price: () => number | null): number | null {
  try {
    return price();
  } catch {
    return null;
  }
}

function priceEach<T extends { testCaseId: string }>({
  history,
  planned,
  price,
}: {
  history: T[];
  planned: string[];
  price: (runs: T[]) => number | null;
}): number | null {
  const usd = planned.map((runId) => price(pricingRuns(history, runId)));

  return usd.every((value) => value !== null) ? average(usd) : null;
}

function describeHistory({
  history,
  noun,
  planned,
  verb,
}: {
  history: { testCaseId: string }[];
  noun: string;
  planned: string[];
  verb: string;
}): string {
  const cases = new Set(planned.map((runId) => getBaseTestCaseId(runId)));
  const known = history.filter((run) => cases.has(getBaseTestCaseId(run.testCaseId)));
  const unknown = cases.size - new Set(known.map((run) => getBaseTestCaseId(run.testCaseId))).size;
  const ownCases = `${verb} from ${plural(known.length, noun)} of the same cases`;
  const task = `the task's average over ${plural(history.length, noun)}`;

  if (unknown === 0) {
    return ownCases;
  }

  return known.length === 0
    ? `${verb} from ${task}`
    : `${ownCases}, and ${task} for ${plural(unknown, "new case")}`;
}

/**
 * A model's own saved runs on the task price its next ones at the tier they'll run at, with the
 * calls the eval made around them. A text model new to the task is priced at its rates on the
 * tokens the task's other models spent in every call of a run, a rough guide; anything else new to
 * the task has no price to go on. A run that measured $0 without recording that it made no call
 * billed in units no output recorded (seconds of audio, say), so its price is unknown too.
 */
function priceRun({
  isOnSeat = false,
  model,
  outputs,
  planned,
  prices,
  tier,
}: {
  isOnSeat?: boolean;
  model: ModelConfig;
  outputs: Map<string, OutputEntry[]>;
  planned: string[];
  prices: GatewayPrices;
  tier: Projection;
}): Price {
  const own = outputs.get(model.id) ?? [];

  if (own.length > 0 && (model.kind === "speech" || model.kind === "transcription")) {
    const usd = priceEach({
      history: own,
      planned,
      price: (runs) => {
        const costs = runs.map((run) => audioRunCost({ prices, run }));
        return costs.every((cost) => cost.known) ? average(costs.map((cost) => cost.usd)) : null;
      },
    });

    return usd === null
      ? null
      : { basis: describeHistory({ history: own, noun: "run", planned, verb: "measured" }), usd };
  }

  if (own.length > 0) {
    const usd = tryPrice(() =>
      priceEach({
        history: own,
        planned,
        price: (runs) => {
          const cost = average(
            runs.map(
              (run) =>
                getRunCost({
                  model,
                  prices,
                  projection: model.kind === "generation" ? tier : undefined,
                  run,
                }) + getCallsCost({ calls: run.extraCalls ?? [], prices }),
            ),
          );

          const isFree = isOnSeat || runs.every((run) => run.calls?.length === 0);
          return cost > 0 || isFree ? cost : null;
        },
      }),
    );

    return usd === null
      ? null
      : { basis: describeHistory({ history: own, noun: "run", planned, verb: "estimated" }), usd };
  }

  const others = [...outputs.values()].flat();

  if (model.kind !== "generation" || others.length === 0) {
    return null;
  }

  const usd = tryPrice(() =>
    priceEach({
      history: others,
      planned,
      price: (runs) => {
        const usage = runs.map((run) =>
          run.calls?.length ? run.calls.map((call) => call.usage) : [run],
        );

        return (
          getCallCost({
            modelId: model.gatewayModelId,
            prices,
            serviceTier: tier({ modelId: model.gatewayModelId, serviceTier: undefined }),
            usage: {
              inputTokens: average(
                usage.map((calls) => sum(calls.map((call) => call.inputTokens))),
              ),
              outputTokens: average(
                usage.map((calls) => sum(calls.map((call) => call.outputTokens))),
              ),
            },
          }) + average(runs.map((run) => getCallsCost({ calls: run.extraCalls ?? [], prices })))
        );
      },
    }),
  );

  if (usd === null || (usd === 0 && !isOnSeat)) {
    return null;
  }

  return { basis: "estimated from other models' tokens", usd };
}

/**
 * Priced from the task's past paid scoring calls. A score saved without one came from a free code
 * check, which says nothing about what the next paid call costs.
 */
function priceJudgment({
  attempts,
  planned,
  prices,
}: {
  attempts: { calls: ModelCall[]; testCaseId: string }[];
  planned: string[];
  prices: GatewayPrices;
}): Price {
  if (
    attempts.length === 0 ||
    attempts.some(({ calls }) => calls.some((call) => call.costUsd === null))
  ) {
    return null;
  }

  const usd = tryPrice(() =>
    priceEach({
      history: attempts,
      planned,
      price: (runs) => average(runs.map(({ calls }) => getCallsCost({ calls, prices }))),
    }),
  );

  return usd === null
    ? null
    : {
        basis: describeHistory({
          history: attempts,
          noun: "paid attempt",
          planned,
          verb: "measured",
        }),
        usd,
      };
}

/** A seat answers what it can for free, and the API the rest: a picture, a tool, a used-up limit. */
function priceEvalRun(params: Omit<Parameters<typeof priceRun>[0], "isOnSeat" | "tier">): Price {
  const { model, outputs } = params;
  const onApi = priceRun({ ...params, tier: priceOnApi });

  const run = {
    modelId: model.gatewayModelId,
    // Without a level of its own, a model runs at the task's, as its last run did.
    reasoning: model.reasoning ?? outputs.get(model.id)?.at(-1)?.generation?.reasoning,
  };

  if (!runsOnSeat(run)) {
    return onApi;
  }

  const onSeat = priceRun({ ...params, isOnSeat: true, tier: priceAtEvalTier(run) });

  return (
    onSeat && {
      basis: `on the subscription, or ${onApi ? formatDollars(onApi.usd) : "an unknown price"} if the API answers`,
      usd: onSeat.usd,
    }
  );
}

/** Counts the work with the same checks the run uses to decide what to generate and score. */
export async function forecastTask({
  fresh,
  latency,
  models,
  paidScoring,
  prices,
  runIds,
  runs,
  task,
}: {
  fresh: boolean;
  paidScoring: boolean;
  latency: boolean;
  models: ModelConfig[];
  prices: GatewayPrices;
  runIds: ReadonlySet<string>;
  runs: number;
  task: RegisteredTask;
}): Promise<ModelForecast[]> {
  const saved = await getAllOutputsForTask(task.id);

  const outputs = new Map(
    [...saved].map(([modelId, modelOutputs]) => [modelId, modelOutputs.outputs] as const),
  );

  const savedResults = await Promise.all(
    [...saved.keys()].map((modelId) => loadScores(task.id, modelId)),
  );

  const attempts = savedResults.flatMap((savedModel) => savedModel.scoringCalls);

  return Promise.all(
    models.map(async (model) => {
      const planned = fresh
        ? null
        : await runsToGenerate(task, model.id, { latency, runsPerTestCase: runs });

      const toScore = fresh ? [] : await outputsToScore(task, model.id, runIds);

      const generated = planned
        ? planned.runs.map(({ runNumber, testCase }) =>
            getTestCaseRunId({ runNumber, testCaseId: testCase.id }),
          )
        : [...runIds];

      const judged = [...new Set([...generated, ...toScore.map((output) => output.testCaseId)])];
      const next = { model, outputs, planned: generated, prices };

      const priceNext = () =>
        latency ? priceRun({ ...next, tier: priceAtProductionTier(task.id) }) : priceEvalRun(next);

      return {
        generate: generated.length,
        judge: paidScoring ? judged.length : 0,
        judgment: paidScoring ? priceJudgment({ attempts, planned: judged, prices }) : null,
        modelId: model.id,
        run: generated.length === 0 ? { basis: "nothing to generate", usd: 0 } : priceNext(),
      };
    }),
  );
}

export function forecastTotal(forecasts: ModelForecast[]): { unknown: boolean; usd: number } {
  const parts = forecasts.flatMap((forecast) => [
    { count: forecast.generate, price: forecast.run },
    { count: forecast.judge, price: forecast.judgment },
  ]);

  const counted = parts.filter((part) => part.count > 0);

  return {
    unknown: counted.some((part) => part.price === null),
    usd: counted.reduce((total, part) => total + part.count * (part.price?.usd ?? 0), 0),
  };
}

function describe(count: number, noun: string, price: Price): string {
  if (count === 0) {
    return `no ${noun}s`;
  }

  if (!price) {
    return `${plural(count, noun)} at an unknown price`;
  }

  return `${plural(count, noun)} × ${formatDollars(price.usd)} (${price.basis}) = ${formatDollars(count * price.usd)}`;
}

export function formatForecast(taskId: string, forecasts: ModelForecast[]): string {
  return forecasts
    .map(
      (forecast) =>
        `${taskId} · ${forecast.modelId}: ${describe(forecast.generate, "run", forecast.run)}; ${describe(forecast.judge, "judgment", forecast.judgment)}`,
    )
    .join("\n");
}
