import { type GatewayPrices } from "@zoonk/ai/pricing/gateway-prices";
import { getCallCost, getRunCost } from "./cost";
import { loadExistingScoredResults } from "./eval-runner";
import { formatDollars } from "./format";
import { type JudgeMode, SCORING_JUDGE_MODEL_ID } from "./judge";
import { average } from "./math";
import { type ModelConfig } from "./models";
import { getAllOutputsForTask } from "./output-loader";
import { type JudgeRun, type OutputEntry, type RegisteredTask } from "./types";

type Price = { basis: string; usd: number } | null;

export type ModelForecast = {
  generate: number;
  judge: number;
  judgment: Price;
  modelId: string;
  run: Price;
};

function tryPrice(price: () => number): number | null {
  try {
    return price();
  } catch {
    return null;
  }
}

/**
 * A model's own saved runs on the task price its next ones. A model new to the task is priced at
 * its rates on the tokens the task's other models spent, which is only a rough guide.
 */
function priceRun({
  model,
  outputs,
  prices,
}: {
  model: ModelConfig;
  outputs: Map<string, OutputEntry[]>;
  prices: GatewayPrices;
}): Price {
  const own = outputs.get(model.id) ?? [];

  if (own.length > 0) {
    const usd = tryPrice(() => average(own.map((run) => getRunCost({ model, prices, run }))));

    return usd === null ? null : { basis: `measured on ${own.length} runs`, usd };
  }

  const others = [...outputs.values()].flat();

  if (others.length === 0) {
    return null;
  }

  const usd = tryPrice(() =>
    getCallCost({
      modelId: model.gatewayModelId,
      prices,
      usage: {
        inputTokens: average(others.map((run) => run.inputTokens)),
        outputTokens: average(others.map((run) => run.outputTokens)),
      },
    }),
  );

  return usd === null ? null : { basis: "estimated from other models' tokens", usd };
}

/** Only the scoring judge runs through OpenAI's batch; a task's own judge keeps its live price. */
function priceJudgment({
  judges,
  mode,
  prices,
}: {
  judges: (JudgeRun | undefined)[];
  mode: JudgeMode;
  prices: GatewayPrices;
}): Price {
  if (judges.length === 0) {
    return null;
  }

  const usd = tryPrice(() =>
    average(
      judges.map((judge) =>
        judge
          ? getCallCost({
              modelId: judge.modelId,
              prices,
              serviceTier:
                mode === "batch" && judge.modelId === SCORING_JUDGE_MODEL_ID ? "batch" : undefined,
              usage: judge.usage,
            })
          : 0,
      ),
    ),
  );

  return usd === null ? null : { basis: `measured on ${judges.length} scores`, usd };
}

export async function forecastTask({
  fresh,
  judging,
  models,
  prices,
  runIds,
  task,
}: {
  fresh: boolean;
  judging: JudgeMode;
  models: ModelConfig[];
  prices: GatewayPrices;
  runIds: ReadonlySet<string>;
  task: RegisteredTask;
}): Promise<ModelForecast[]> {
  const saved = await getAllOutputsForTask(task.id);

  const outputs = new Map(
    [...saved].map(([modelId, modelOutputs]) => [modelId, modelOutputs.outputs] as const),
  );

  const savedResults = await Promise.all(
    [...saved.keys()].map((modelId) => loadExistingScoredResults(task.id, modelId)),
  );

  const results = savedResults.flat();

  const judgment =
    judging === "off"
      ? null
      : priceJudgment({ judges: results.map((result) => result.judge), mode: judging, prices });

  return Promise.all(
    models.map(async (model) => {
      const own = outputs.get(model.id) ?? [];
      const savedRuns = new Set(own.map((run) => run.testCaseId));

      const ownResults = await loadExistingScoredResults(task.id, model.id);
      const scoredRuns = new Set(ownResults.map((result) => result.testCase.id));
      const runs = [...runIds];
      const generate = fresh ? runs.length : runs.filter((id) => !savedRuns.has(id)).length;

      const unscoredSaved = fresh
        ? 0
        : runs.filter((id) => savedRuns.has(id) && !scoredRuns.has(id)).length;

      return {
        generate,
        judge: judging === "off" ? 0 : generate + unscoredSaved,
        judgment,
        modelId: model.id,
        run:
          generate === 0
            ? { basis: "nothing to generate", usd: 0 }
            : priceRun({ model, outputs, prices }),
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
    return `${count} ${noun}s at an unknown price`;
  }

  return `${count} ${noun}s × ${formatDollars(price.usd)} (${price.basis}) = ${formatDollars(count * price.usd)}`;
}

export function formatForecast(taskId: string, forecasts: ModelForecast[]): string {
  return forecasts
    .map(
      (forecast) =>
        `${taskId} · ${forecast.modelId}: ${describe(forecast.generate, "run", forecast.run)}; ${describe(forecast.judge, "judgment", forecast.judgment)}`,
    )
    .join("\n");
}
