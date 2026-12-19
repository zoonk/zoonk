import { parseArgs } from "node:util";
import {
  type LanguageSummary,
  REQUIRED_LANGUAGES,
  formatLanguageResults,
  getTestCaseLanguage,
  summarizeByLanguage,
} from "@/lib/case-languages";
import { assertWithinForecast } from "@/lib/comparisons/forecast";
import { hashJson } from "@/lib/comparisons/identity";
import { plural } from "@/lib/comparisons/words";
import { runInOrder } from "@/lib/concurrency";
import { getCallsCost } from "@/lib/cost";
import {
  getTaskResults,
  loadExistingScoredResults,
  removeModelResultRuns,
  scoreOutputs,
} from "@/lib/eval-runner";
import {
  type EvalSummary,
  HISTORICAL_ATTEMPTS_NOTE,
  aggregateEvalResults,
  formatAverageScore,
  formatCodeChecks,
  formatFailureCounts,
  formatKeyFlaws,
} from "@/lib/eval-summary";
import { LATENCY_SAMPLE, routeEvalCalls } from "@/lib/eval-tier";
import { failedCaseIds } from "@/lib/failed-cases";
import {
  formatDollars,
  formatLatencyBudget,
  formatLatencyVerdict,
  formatMeasuredSeconds,
  formatPercent,
} from "@/lib/format";
import {
  type JudgeMode,
  forgetUsedAnswers,
  loadBatchAnswers,
  setJudgeMode,
  settleJudgeBatches,
} from "@/lib/judge";
import { isNearLatencyBudget, meetsLatencyBudget } from "@/lib/latency";
import {
  type ModelConfig,
  assertTakesNewRuns,
  getModelById,
  getModelDisplayName,
} from "@/lib/models";
import { generateOutputs } from "@/lib/output-generator";
import {
  findTestCaseForOutput,
  getAllOutputsForTask,
  removeModelOutputRuns,
} from "@/lib/output-loader";
import { forecastTask, forecastTotal, formatForecast } from "@/lib/run-forecast";
import { pullSavedResults, taskResults } from "@/lib/saved-results";
import { calculateScore, hasValidScore } from "@/lib/score-calculation";
import { describeBranchSpend, recordSpend } from "@/lib/spend-ledger";
import {
  getMeteredCalls,
  isPricedFromOutputs,
  meterModelCalls,
  meterWork,
  meteredCallCount,
  recordCalls,
} from "@/lib/spend-meter";
import { assertPromptsCurrent } from "@/lib/stale-prompts";
import { type TaskStats, getSpent, getStatsFromResults } from "@/lib/stats";
import { countScoredModels } from "@/lib/task-results";
import { getTestCaseRunIds } from "@/lib/test-case-runs";
import {
  type EvalResult,
  type RegisteredTask,
  type TaskEvalResults,
  type TestCase,
} from "@/lib/types";
import { RUNS_PER_TEST_CASE, TASK_GROUPS, getTaskById } from "@/tasks";
import { checkVerdicts } from "@/tasks/check-cited-facts/task";
import { countUncoveredSkills } from "@/tasks/course-outline/scorer";
import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";
import { type GatewayPrices } from "@zoonk/ai/pricing/gateway-prices";
import { TASK_WAITS } from "@zoonk/ai/task-waits";

type ReportRow = {
  unscoredMissingSkills?: number;
  results: EvalResult[];
  summary: EvalSummary;
  languages: LanguageSummary[];
  modelName: string;
  meetsBudget: boolean | null;
  modelId: string;
  nearBudget: boolean;
  sampled: number;
  spent: number;
  stats: TaskStats;
};

function fail(message: string): never {
  throw new Error(message);
}

function parseJudging({
  fresh,
  saved,
  score,
  "score-now": scoreNow,
}: {
  fresh: boolean;
  saved: boolean;
  score: boolean;
  "score-now": boolean;
}): JudgeMode {
  if (saved && (fresh || score || scoreNow)) {
    fail("--saved reads results without calling any model: drop --fresh, --score and --score-now.");
  }

  if (score && scoreNow) {
    fail("Pass --score (a batch at half price) or --score-now (live, full price), not both.");
  }

  if (score) {
    return "batch";
  }

  return scoreNow ? "live" : "off";
}

function parseLimitUsd(value: string | undefined): number {
  const limitUsd = value === undefined ? 1 : Number(value);

  if (!Number.isFinite(limitUsd) || limitUsd < 0) {
    fail(`--limit-usd takes an amount in dollars: ${value}`);
  }

  return limitUsd;
}

function defaultRuns({ latency }: { latency: boolean }): number {
  return latency ? LATENCY_SAMPLE.runs : RUNS_PER_TEST_CASE;
}

function sampleLimit({
  case: caseIds,
  latency,
  limit,
}: {
  case?: string[];
  latency: boolean;
  limit?: string;
}): number | undefined {
  if (limit) {
    return Number(limit);
  }

  return latency && !caseIds?.length ? LATENCY_SAMPLE.cases : undefined;
}

function parseCliArgs() {
  const { values } = parseArgs({
    options: {
      case: { multiple: true, type: "string" },
      confirm: { default: false, type: "boolean" },
      failed: { default: false, type: "boolean" },
      fresh: { default: false, type: "boolean" },
      language: { multiple: true, type: "string" },
      latency: { default: false, type: "boolean" },
      limit: { type: "string" },
      "limit-usd": { type: "string" },
      model: { multiple: true, type: "string" },
      runs: { type: "string" },
      saved: { default: false, type: "boolean" },
      score: { default: false, type: "boolean" },
      "score-now": { default: false, type: "boolean" },
      task: { multiple: true, type: "string" },
    },
  });

  const tasks = (values.task ?? []).map(
    (taskId) => getTaskById(taskId) ?? fail(`Unknown task: ${taskId}`),
  );

  const modelIds = [...new Set(values.model)];
  const unknownModel = modelIds.find((modelId) => !getModelById(modelId));

  if (
    (tasks.length === 0 && !values.saved) ||
    (modelIds.length === 0 && !values.saved) ||
    unknownModel
  ) {
    fail(
      `Pass at least one --task and one known --model, or --saved to read what's saved.${unknownModel ? ` Unknown: ${unknownModel}` : ""}`,
    );
  }

  const judging = parseJudging(values);
  const limitUsd = parseLimitUsd(values["limit-usd"]);

  if (!values.saved) {
    modelIds
      .map((modelId) => getModelById(modelId))
      .forEach((model) => model && assertTakesNewRuns(model));
  }

  if (values.latency && values.saved) {
    fail("--latency runs a sample at the production tier: drop --saved.");
  }

  const runs =
    values.runs === undefined ? defaultRuns({ latency: values.latency }) : Number(values.runs);

  if (!Number.isInteger(runs) || runs < 1) {
    fail(`--runs takes a whole number from 1: ${values.runs}`);
  }

  return {
    caseIds: values.case ?? [],
    confirm: values.confirm,
    failed: values.failed,
    fresh: values.fresh || (values.failed && !values.saved),
    judging,
    languages: values.language ?? [],
    latency: values.latency,
    limit: sampleLimit(values),
    limitUsd,
    modelIds,
    runs,
    saved: values.saved,
    tasks,
  };
}

type CaseFilters = { caseIds: string[]; languages: string[] };

function matchesFilters({ caseIds, languages }: CaseFilters, testCase: TestCase): boolean {
  const matchesLanguage =
    languages.length === 0 || languages.includes(getTestCaseLanguage(testCase) ?? "");

  const matchesId = caseIds.length === 0 || caseIds.some((text) => testCase.id.includes(text));

  return matchesLanguage && matchesId;
}

function sampleTestCases({
  filters,
  limit,
  testCases,
}: {
  filters: CaseFilters;
  limit?: number;
  testCases: TestCase[];
}): TestCase[] {
  const filtered = testCases.filter((testCase) => matchesFilters(filters, testCase));

  if (!limit || limit >= filtered.length) {
    return filtered;
  }

  const groups = Map.groupBy(filtered, (testCase) =>
    JSON.stringify([testCase.expected ?? null, getTestCaseLanguage(testCase)]),
  );

  const groupList = [...groups.values()];
  const largestGroup = Math.max(...groupList.map((group) => group.length));

  return Array.from({ length: largestGroup }, (_, index) =>
    groupList.flatMap((group) => group.slice(index, index + 1)),
  )
    .flat()
    .slice(0, limit);
}

function getRunIds(testCases: TestCase[], runsPerTestCase: number): Set<string> {
  return new Set(getTestCaseRunIds({ runsPerTestCase, testCases }));
}

/**
 * Every model's sampled runs go before the first one is generated, so a run that's stopped and
 * started again without `--fresh` regenerates them all instead of keeping a later model's old ones.
 */
async function clearRuns({
  modelIds,
  runIds,
  task,
}: {
  modelIds: string[];
  runIds: Set<string>;
  task: RegisteredTask;
}) {
  await Promise.all(
    modelIds.flatMap((modelId) => [
      removeModelOutputRuns({ modelId, runIds, taskId: task.id }),
      removeModelResultRuns({ modelId, runIds, taskId: task.id }),
    ]),
  );
}

async function generate({
  latency,
  model,
  prices,
  runs,
  task,
}: {
  latency: boolean;
  model: ModelConfig;
  prices: GatewayPrices;
  runs: number;
  task: RegisteredTask;
}): Promise<number> {
  const { calls } = await meterWork(async () => {
    const generated = await generateOutputs(task, model.id, { latency, runsPerTestCase: runs });

    if (isPricedFromOutputs(model.kind)) {
      recordCalls(generated.map((usage) => ({ modelId: model.gatewayModelId, usage })));
    }
  });

  return getCallsCost({ calls, prices });
}

/**
 * Scores every model's new outputs and returns what each model's scoring paid live. A batch judge
 * needs two passes: the first asks for the judgments, the second reads them once the batch has
 * answered. The batch is paid once for the whole task, so it's reported on its own line.
 */
async function scoreTask({
  judging,
  modelIds,
  prices,
  runIds,
  task,
}: {
  judging: JudgeMode;
  modelIds: string[];
  prices: GatewayPrices;
  runIds: Set<string>;
  task: RegisteredTask;
}): Promise<Map<string, number>> {
  const spent = new Map<string, number>();

  const pass = () =>
    modelIds.reduce(async (previous, modelId) => {
      const waiting = await previous;
      const { calls, result } = await meterWork(() => scoreOutputs(task, modelId, runIds));
      spent.set(modelId, (spent.get(modelId) ?? 0) + getCallsCost({ calls, prices }));
      return waiting + result.waiting;
    }, Promise.resolve(0));

  if (judging === "batch") {
    await loadBatchAnswers(task.id);
  }

  let waiting = await pass();

  if (waiting > 0 && judging === "batch") {
    const { calls, result: answered } = await meterWork(() => settleJudgeBatches(task.id));

    process.stdout.write(
      `${task.id}: the judge's batch cost ${formatDollars(getCallsCost({ calls, prices }))}.\n`,
    );

    if (answered > 0) {
      waiting = await pass();
    }
  }

  if (judging === "batch") {
    await forgetUsedAnswers(task.id);
  }

  if (waiting > 0) {
    process.stdout.write(
      judging === "off"
        ? `${task.id}: ${plural(waiting, "output")} left unscored. The judge runs only when asked: --score sends it as a batch at half price, --score-now calls it live.\n`
        : `${task.id}: ${plural(waiting, "output")} still have no score. Run the same command again to send them to the judge again.\n`,
    );
  }

  return spent;
}

type ModelRun = { evalResults: TaskEvalResults; modelId: string; spent: number | null };

function reportModel({
  evalResults,
  modelId,
  prices,
  sampled,
  spent,
  task,
}: ModelRun & { prices: GatewayPrices; sampled: number; task: RegisteredTask }): ReportRow {
  const stats = getStatsFromResults({ evalResults, prices });
  const model = getModelById(modelId);
  const latency = { budget: task.latencyBudget, latency: stats.latency };

  return {
    languages: summarizeByLanguage({ results: evalResults.results, testCases: task.testCases }),
    meetsBudget: meetsLatencyBudget(latency),
    modelId,
    modelName: model ? getModelDisplayName({ model, outputs: evalResults.outputs }) : modelId,
    nearBudget: isNearLatencyBudget(latency),
    results: evalResults.results,
    sampled,
    spent: spent ?? getSpent(stats),
    stats,
    summary: aggregateEvalResults(evalResults),
  };
}

function formatPerLabel(stats: TaskStats): string {
  return (stats.classification?.perLabel ?? [])
    .map((item) => `${item.label} ${item.correct}/${item.total}`)
    .join(", ");
}

async function countUnscoredGaps(
  task: RegisteredTask,
  { modelId, outputs, results }: TaskEvalResults,
) {
  const scored = new Set(results.map((result) => result.testCase.id));
  const unscored = outputs.filter((entry) => !scored.has(entry.testCaseId));

  if (unscored.length === 0) {
    return 0;
  }

  const saved = unscored.some((entry) => !entry.caseInputHash)
    ? await loadExistingScoredResults(task.id, modelId)
    : [];

  const inputs = new Map(
    saved.map((result) => [result.outputHash, hashJson(result.testCase.userInput)]),
  );

  return unscored.reduce((count, entry) => {
    const testCase = findTestCaseForOutput({ task, testCaseId: entry.testCaseId });
    const input = entry.caseInputHash ?? inputs.get(hashJson(entry));

    return testCase && hashJson(testCase.userInput) === input
      ? count + countUncoveredSkills({ output: entry.output, testCase })
      : count;
  }, 0);
}

function formatChecks({ row, taskId }: { row: ReportRow; taskId: string }): string {
  if (taskId === "check-cited-facts" && row.results.length > 0) {
    const verdicts = row.results.map((result) => checkVerdicts(result));
    const valid = verdicts.filter((result) => result !== null);
    const accepted = valid.flatMap((result) => result.accepted).length;
    const missed = valid.flatMap((result) => result.missed).length;
    const supported = valid.reduce((sum, result) => sum + result.positives, 0);
    const invalid = verdicts.length - valid.length;
    const decision = accepted > 0 || invalid > 0 ? "Reject · " : "";
    return `${decision}${accepted} unsupported accepted · ${supported - missed}/${supported} supported kept${invalid ? ` · ${invalid} invalid batches` : ""}`;
  }

  const checks = formatCodeChecks(row.summary);

  if (taskId !== "course-outline") {
    return checks;
  }

  const unscored = row.unscoredMissingSkills ?? 0;

  const uncovered = row.results.reduce(
    (sum, result) => sum + countUncoveredSkills(result),
    unscored,
  );

  if (uncovered === 0) {
    return checks;
  }

  const detail = unscored > 0 ? ` (${unscored} in unscored outlines)` : "";
  const scored = row.summary.codeChecks ? ` · ${checks} in scored outlines` : "";
  return `Reject for coverage · ${uncovered} requested skills missing${detail}${scored}`;
}

function formatRow({
  hasBudget,
  row,
  taskId,
}: {
  hasBudget: boolean;
  row: ReportRow;
  taskId: string;
}): string {
  const model = getModelById(row.modelId);

  const accuracy = row.stats.classification
    ? formatPercent(row.stats.classification.accuracy)
    : "—";

  return [
    row.modelName,
    model?.kind ?? "",
    formatAverageScore(row.summary),
    accuracy,
    formatChecks({ row, taskId }),
    formatKeyFlaws(row.summary),
    formatDollars(row.stats.costPer1000Runs),
    formatMeasuredSeconds(row.stats.latency, "p50"),
    formatMeasuredSeconds(row.stats.latency, "p95"),
    ...(hasBudget ? [formatLatencyVerdict(row)] : []),
    `${row.summary.scored}/${row.sampled}`,
    row.summary.attempted,
    row.summary.generated,
    formatFailureCounts(row.summary),
    formatPerLabel(row.stats) || "—",
    ...formatLanguageResults(row.languages).map((result) => result.text),
    formatDollars(row.spent),
    `eval-results/results/${taskId}/${row.modelId.replaceAll("/", "-")}.json`,
  ].join(" | ");
}

function formatReport({ rows, task }: { rows: ReportRow[]; task: RegisteredTask }): string {
  // The columns that decide between models come first; how complete the run was follows.
  const headers = [
    "Model",
    "Kind",
    "Avg score (scored outputs)",
    ...(task.id === "transcribe-speech"
      ? ["Normalized transcript accuracy", "Exact word flags (speech only)"]
      : [
          task.evaluationLabel ? `${task.evaluationLabel} accuracy` : "Accuracy",
          task.id === "goal-specificity" ? "Goal split checks" : "Code checks",
        ]),
    "Judge-flagged key flaws",
    "Estimated cost / 1k runs",
    "p50",
    "p95",
    ...(task.latencyBudget ? ["Budget"] : []),
    task.evaluationLabel ? "Full outputs scored / sampled" : "Scored / sampled",
    "Attempted (recorded)",
    "Generated",
    "Generation failures",
    "Per label (correct/total)",
    ...REQUIRED_LANGUAGES.map((language) => language.toUpperCase()),
    "Spent",
    "Per-case judge notes",
  ];

  return [
    `\n### ${task.name} (${task.id})\n`,
    HISTORICAL_ATTEMPTS_NOTE,
    `Wait: ${TASK_WAITS[task.id]}. Estimates per 1k runs price each run's tokens at the tier production runs the model at; Spent is what this eval paid. p50 and p95 come from runs at that tier (sample them with --latency); a figure marked with another tier is that tier's wait, not the learner's.`,
    "Spend includes recorded charges only. Missing historical calls and unknown audio prices are excluded.\n",
    ...(task.latencyBudget ? [`Latency budget: ${formatLatencyBudget(task.latencyBudget)}\n`] : []),
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map(
      (row) => `| ${formatRow({ hasBudget: Boolean(task.latencyBudget), row, taskId: task.id })} |`,
    ),
  ].join("\n");
}

type TaskPlan = { modelIds: string[]; runIds: Set<string>; task: RegisteredTask };

async function runTask({
  fresh,
  judging,
  latency,
  plan: { modelIds, runIds, task },
  prices,
  runs,
  saved,
}: {
  fresh: boolean;
  judging: JudgeMode;
  latency: boolean;
  plan: TaskPlan;
  prices: GatewayPrices;
  runs: number;
  saved: boolean;
}): Promise<ReportRow[]> {
  const generationSpent = new Map<string, number>();

  if (!saved && fresh) {
    await clearRuns({ modelIds, runIds, task });
  }

  if (!saved) {
    await runInOrder(modelIds, async (modelId) => {
      const model = getModelById(modelId) ?? fail(`Unknown model: ${modelId}`);
      generationSpent.set(modelId, await generate({ latency, model, prices, runs, task }));
    });
  }

  const scoringSpent = saved ? null : await scoreTask({ judging, modelIds, prices, runIds, task });

  const models: ModelRun[] = await Promise.all(
    modelIds.map(async (modelId) => ({
      evalResults: (await getTaskResults(task.id, modelId, runIds)) ?? {
        modelId,
        outputs: [],
        results: [],
        taskId: task.id,
      },
      modelId,
      spent: scoringSpent
        ? (generationSpent.get(modelId) ?? 0) + (scoringSpent.get(modelId) ?? 0)
        : null,
    })),
  );

  if (task.id !== "language-audio") {
    return Promise.all(
      models.map(async (model) => {
        const row = reportModel({ ...model, prices, sampled: runIds.size, task });

        return task.id === "course-outline"
          ? { ...row, unscoredMissingSkills: await countUnscoredGaps(task, model.evalResults) }
          : row;
      }),
    );
  }

  const shared = models.reduce(
    (cases, { evalResults }) =>
      cases.intersection(
        new Set(
          evalResults.results
            .filter((result) => !result.listeningReview)
            .map((result) => result.testCase.id),
        ),
      ),
    runIds,
  );

  process.stdout.write(`Language audio scores use ${shared.size} shared case runs.\n`);

  return models.map((model) => {
    const { evalResults } = model;
    const results = evalResults.results.filter((result) => shared.has(result.testCase.id));
    const needsListening = evalResults.results.filter((result) => result.listeningReview);

    process.stdout.write(`${model.modelId} · Needs a listen: ${needsListening.length}\n`);

    for (const result of evalResults.results) {
      const conclusion = result.listeningReview?.conclusion ?? result.steps?.[0]?.conclusion ?? "";

      if (conclusion.startsWith("Needs a listen:") || conclusion.startsWith("Confirmed misread:")) {
        process.stdout.write(`${model.modelId} · ${conclusion}\n`);
      } else if (result.classification?.predicted === "misread") {
        const { audioPath } = JSON.parse(result.output) as { audioPath: string };
        process.stdout.write(`${model.modelId} · Legacy flag: eval-results/audio/${audioPath}\n`);
      }
    }

    return reportModel({
      ...model,
      evalResults: { ...evalResults, results },
      prices,
      sampled: runIds.size,
      task,
    });
  });
}

/** With `--failed`, only the cases a saved run of these models failed, run again from scratch. */
async function casesToRun({
  failed,
  modelIds,
  runs,
  task,
}: {
  failed: boolean;
  modelIds: string[];
  runs: number;
  task: RegisteredTask;
}): Promise<TestCase[]> {
  if (!failed) {
    return task.testCases;
  }

  const ids = await failedCaseIds({ modelIds, runsPerTestCase: runs, task });
  process.stdout.write(`${task.id}: ${plural(ids.size, "case")} failed on a saved run.\n`);
  return task.testCases.filter((testCase) => ids.has(testCase.id));
}

async function planTasks({
  caseIds,
  failed,
  languages,
  limit,
  modelIds,
  runs,
  tasks,
}: ReturnType<typeof parseCliArgs>): Promise<TaskPlan[]> {
  const filters = { caseIds, languages };

  return Promise.all(
    tasks.map(async (task) => {
      const models = modelIds.length > 0 ? modelIds : await savedModelIds(task.id);
      const testCases = await casesToRun({ failed, modelIds: models, runs, task });

      const sampled = { ...task, testCases: sampleTestCases({ filters, limit, testCases }) };

      return { modelIds: models, runIds: getRunIds(sampled.testCases, runs), task: sampled };
    }),
  );
}

/** Prints what the run will cost before any model is called and stops past `--limit-usd`. */
async function checkForecast({
  args,
  plans,
  prices,
}: {
  args: ReturnType<typeof parseCliArgs>;
  plans: TaskPlan[];
  prices: GatewayPrices;
}) {
  const forecasts = await Promise.all(
    plans.map(async (plan) => ({
      forecasts: await forecastTask({
        fresh: args.fresh,
        judging: args.judging,
        latency: args.latency,
        models: plan.modelIds.map(
          (modelId) => getModelById(modelId) ?? fail(`Unknown model: ${modelId}`),
        ),
        prices,
        runIds: plan.runIds,
        runs: args.runs,
        task: plan.task,
      }),
      taskId: plan.task.id,
    })),
  );

  const total = forecastTotal(forecasts.flatMap((item) => item.forecasts));
  const spentSoFar = await Promise.all(plans.map((plan) => describeBranchSpend(plan.task.id)));

  const judge = {
    batch: "judge in a batch, half price",
    live: "judge live, full price",
    off: "no judge",
  }[args.judging];

  process.stdout.write(
    [
      `\nForecast (${judge}, ${args.latency ? "a latency sample at the production tier" : "flex, standard for a call with a deadline"}):`,
      ...forecasts.map((item) => formatForecast(item.taskId, item.forecasts)),
      `Total: ${total.unknown ? "at least " : ""}${formatDollars(total.usd)} (limit ${formatDollars(args.limitUsd)}).`,
      ...spentSoFar,
      "",
    ].join("\n"),
  );

  assertWithinForecast({ confirm: args.confirm, limit: args.limitUsd, ...total });
}

async function runEvals(args: ReturnType<typeof parseCliArgs>) {
  const { caseIds, fresh, judging, latency, runs, saved } = args;
  const prices = GATEWAY_PRICES;
  const plans = await planTasks(args);

  if (!saved) {
    await assertPromptsCurrent(plans.map((plan) => plan.task.id));
    await checkForecast({ args, plans, prices });
  }

  setJudgeMode(judging);

  const reports = await plans.reduce<Promise<{ rows: ReportRow[]; task: RegisteredTask }[]>>(
    async (previous, plan) => [
      ...(await previous),
      {
        rows: await withSpendRecorded({ prices, taskId: plan.task.id }, () =>
          runTask({ fresh, judging, latency, plan, prices, runs, saved }),
        ),
        task: plan.task,
      },
    ],
    Promise.resolve([]),
  );

  const totalSpent = saved
    ? reports.flatMap((report) => report.rows).reduce((total, row) => total + row.spent, 0)
    : getCallsCost({ calls: getMeteredCalls(), prices });

  const output = [
    ...reports.map((report) => formatReport(report)),
    ...(saved && caseIds.length > 0 ? reports.map((report) => formatCaseNotes(report.rows)) : []),
    `\nPrices from the gateway list saved at ${prices.fetchedAt}. ${saved ? "Saved runs cost" : "Total spent"}: ${formatDollars(totalSpent)}.`,
  ].join("\n");

  process.stdout.write(`${output}\n`);
}

/** Each task's spend joins the branch's ledger as it ends, a failed task's included. */
async function withSpendRecorded<T>(
  { prices, taskId }: { prices: GatewayPrices; taskId: string },
  work: () => Promise<T>,
): Promise<T> {
  const start = meteredCallCount();

  try {
    return await work();
  } finally {
    const usd = (() => {
      try {
        return getCallsCost({ calls: getMeteredCalls(start), prices });
      } catch {
        return 0;
      }
    })();

    await recordSpend({ command: "eval:run", taskId, usd });
  }
}

/** Models with saved outputs for a task, so `--saved` works without naming them. */
async function savedModelIds(taskId: string): Promise<string[]> {
  const outputs = await getAllOutputsForTask(taskId);
  const saved = [...outputs.keys()].toSorted();
  const unpriced = saved.filter((modelId) => !getModelById(modelId));

  if (unpriced.length > 0) {
    process.stdout.write(
      `${taskId}: left out saved outputs from models no longer in src/lib/models.ts, which can't be priced: ${unpriced.join(", ")}\n`,
    );
  }

  return saved.filter((modelId) => getModelById(modelId));
}

function caseNote(result: EvalResult): string {
  if (result.classification?.labelOnly) {
    const { expected, predicted } = result.classification;
    return `- ${result.testCase.id} · classification only · expected ${expected}, got ${predicted ?? "no label"}`;
  }

  const score = hasValidScore(result) ? calculateScore(result).toFixed(2) : "needs a look";
  const { codeCheck } = result;

  const notes = [
    ...(codeCheck
      ? [
          `code checks: ${codeCheck.passed}/${codeCheck.total} parts passed. ${codeCheck.problems.join(" ")}`,
        ]
      : []),
    ...(result.problems ?? []).map(
      (problem) => `${problem.severity} (${problem.criterion}): ${problem.problem}`,
    ),
    ...(result.steps ?? []).map((step) => `${step.kind}: ${step.conclusion}`),
  ];

  return [`- ${result.testCase.id} · ${score}`, ...notes.map((note) => `  - ${note}`)].join("\n");
}

/** With `--saved --case`, each sampled case's score and the judge's notes, per model. */
function formatCaseNotes(rows: ReportRow[]): string {
  return rows
    .map((row) =>
      [`\n#### ${row.modelId}`, ...row.results.map((result) => caseNote(result))].join("\n"),
    )
    .join("\n");
}

async function listSavedTasks() {
  const groups = await Promise.all(
    TASK_GROUPS.map(async (group) => {
      const counts = await Promise.all(
        group.tasks.map(async (task) => [task.id, await countScoredModels(task.id)] as const),
      );

      return [
        `\n${group.name}`,
        ...counts.map(
          ([taskId, count]) => `  ${taskId}: ${plural(count, "model")} with saved results`,
        ),
      ].join("\n");
    }),
  );

  process.stdout.write(`${groups.join("\n")}\n`);
}

async function main() {
  routeEvalCalls();
  meterModelCalls();
  const args = parseCliArgs();

  if (args.tasks.length === 0) {
    await listSavedTasks();
    return;
  }

  await pullSavedResults(...args.tasks.map((task) => taskResults(task.id)));

  try {
    await runEvals(args);
  } catch (error) {
    const spent = getCallsCost({ calls: getMeteredCalls(), prices: GATEWAY_PRICES });
    process.stdout.write(`\nThe run failed after ${formatDollars(spent)} of model calls.\n`);
    throw error;
  }
}

await main();
