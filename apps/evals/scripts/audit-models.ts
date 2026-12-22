import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { hashJson } from "@/lib/comparisons/identity";
import { manifestSchema } from "@/lib/comparisons/schemas";
import { directory, listComparisons, readOptional } from "@/lib/comparisons/storage";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { getTaskResults, loadExistingScoredResults } from "@/lib/eval-runner";
import { formatDollars, formatMeasuredSeconds } from "@/lib/format";
import { meetsLatencyBudget } from "@/lib/latency";
import { DEFAULT_REASONING, getModelById, onlyClassifies } from "@/lib/models";
import { ROUNDING, isAtMostSlight, isNewerModel } from "@/lib/newer-model";
import { type NamedModel, findNamedModels, readModelFiles } from "@/lib/newer-model-gaps";
import { getAllOutputsForTask } from "@/lib/output-loader";
import { pullSavedResults, taskResults } from "@/lib/saved-results";
import { type TaskStats, getStatsFromResults } from "@/lib/stats";
import { getBaseTestCaseId, getTestCaseRunIds } from "@/lib/test-case-runs";
import { type EvalResult, type RegisteredTask } from "@/lib/types";
import { TASK_GROUPS } from "@/tasks";
import { JEV_MODEL_ID } from "@zoonk/ai/evaluate/evaluation-models";
import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";

const TASKS_DIR = path.resolve("src/tasks");
const AI_TASKS_DIR = path.resolve("../../packages/ai/src/tasks");
const FAMILIES = ["openai", "anthropic", "google"] as const;

/** Where an eval calls production: its `task.ts`, or the `generate.ts` a pipeline eval keeps apart. */
const ENTRY_FILES = ["task.ts", "generate.ts"];

/** Enough to count every saved run: comparisons run each case a few times. */
const MAX_RUNS_READ = 10;

/** A code check's score when it found nothing wrong. */
const FULL_MARKS = 10;

type ChainModel = { model: string; reasoning: string };
type Chain = { aiTask: string; models: ChainModel[] };

type ModelRuns = {
  gatewayModelId: string;
  kind: string;
  modelId: string;
  reasoning: string;
  /** Whether every run records the reasoning it ran at; runs before 21 Nov 2026 don't. */
  reasoningKnown: boolean;
  runs: number;
  /** Runs per case, on the case's current input. */
  runsPerCase: Map<string, number>;
  /** Classified runs, and those right on every code check, not only on their label. */
  checked: { right: number; total: number };
  stats: TaskStats;
};

type Evidence = { compared: ChainModel[]; ran: ModelRuns[]; saved: string[] };

/** A decision model id, or Jev's constant. */
function readDecisionModel(match: RegExpExecArray | null): string | undefined {
  return match?.groups?.id ?? (match ? JEV_MODEL_ID : undefined);
}

/**
 * A task that decides through `evaluateQuestions` or `classify` runs its decision chain in
 * production (`EVALUATION_MODEL` or `DECISION_MODEL`, else Jev, then its fallback), even when it
 * also keeps a text chain for evals.
 */
function readDecisionChain(source: string): ChainModel[] | null {
  if (!/\b(?:evaluateQuestions|classify)\(/u.test(source)) {
    return null;
  }

  const model =
    readDecisionModel(
      /const (?:EVALUATION_MODEL|DECISION_MODEL)\b[^=]*=\s*(?:"(?<id>[^"]+)"|JEV_MODEL_ID)/u.exec(
        source,
      ),
    ) ?? JEV_MODEL_ID;

  const fallback =
    readDecisionModel(/fallbackModel:\s*JEV_MODEL_ID/u.exec(source)) ??
    readDecisionModel(
      /const (?:FALLBACK_EVALUATION_MODEL|fallbackModel)\b[^=]*=\s*(?:"(?<id>[^"]+)"|JEV_MODEL_ID)/u.exec(
        source,
      ),
    );

  return [model, ...(fallback ? [fallback] : [])].map((id) => ({
    model: id,
    reasoning: DEFAULT_REASONING,
  }));
}

/**
 * A chain as its AI task declares it (`defaultModel`, `defaultReasoning`, and `fallbackModels` or
 * `defaultFallbackModels`). A fallback runs at the call's reasoning unless the chain gives it its own.
 */
function readChain(source: string): ChainModel[] | null {
  const decisionChain = readDecisionChain(source);

  if (decisionChain) {
    return decisionChain;
  }

  const defaultModel = /const defaultModel\b[^=]*=\s*"(?<id>[^"]+)"/u.exec(source)?.groups?.id;

  if (!defaultModel) {
    return null;
  }

  const reasoning =
    /const defaultReasoning\b[^=]*=\s*"(?<level>[^"]+)"/u.exec(source)?.groups?.level ??
    DEFAULT_REASONING;

  const fallbacks =
    /const (?:fallbackModels|defaultFallbackModels)\b[^=]*=\s*\[(?<list>[\s\S]*?)\]/u.exec(source)
      ?.groups?.list ?? "";

  const entries = [...fallbacks.matchAll(/\{[^}]*\}|"[^"]+"/gu)].map(([entry]) => ({
    model: /"(?<id>[\w.-]+\/[\w.-]+)"/u.exec(entry)?.groups?.id ?? "",
    reasoning: /reasoning:\s*"(?<level>[^"]+)"/u.exec(entry)?.groups?.level ?? reasoning,
  }));

  return [{ model: defaultModel, reasoning }, ...entries.filter((entry) => entry.model)];
}

/** The production chains behind an eval: those of the AI tasks its entry files import. */
async function readChains(taskId: string): Promise<Chain[]> {
  const sources = await Promise.all(
    ENTRY_FILES.map((file) => readFile(path.join(TASKS_DIR, taskId, file), "utf8").catch(() => "")),
  );

  const aiTasks = new Set(
    sources.flatMap((source) =>
      [...source.matchAll(/@zoonk\/ai\/tasks\/(?<aiTask>[\w/-]+)/gu)].flatMap((match) =>
        match.groups?.aiTask ? [match.groups.aiTask] : [],
      ),
    ),
  );

  const chains = await Promise.all(
    [...aiTasks].map(async (aiTask) => {
      const source = await readFile(path.join(AI_TASKS_DIR, `${aiTask}.ts`), "utf8").catch(
        () => "",
      );

      const models = readChain(source);
      return models ? [{ aiTask, models }] : [];
    }),
  );

  return chains.flat();
}

/**
 * Models a saved blind comparison generated for the task, counted only while every case it froze
 * still has the same input and expectations: a comparison on changed cases is stale evidence.
 */
async function readCompared(
  task: RegisteredTask,
  { stale = false }: { stale?: boolean } = {},
): Promise<ChainModel[]> {
  const ids = await listComparisons(task.id);
  const current = new Map(task.testCases.map((testCase) => [testCase.id, testCase]));

  const models = await Promise.all(
    ids.map(async (id) => {
      const manifest = await readOptional(
        path.join(directory(task.id, id), "manifest.json"),
        manifestSchema,
      );

      const fresh = manifest?.cases.every((frozen) => {
        const testCase = current.get(frozen.id);

        return (
          testCase !== undefined &&
          hashJson(frozen.input) === hashJson(testCase.userInput) &&
          frozen.expectations.trim() === (testCase.expectations ?? "").trim()
        );
      });

      const variants =
        manifest && (fresh || stale)
          ? [manifest.variants.challenger, manifest.variants.incumbent]
          : [];

      return variants.flatMap((variant) =>
        variant
          ? [
              {
                model: variant.model.split(/[:@]/u)[0] ?? variant.model,
                reasoning: variant.reasoning,
              },
            ]
          : [],
      );
    }),
  );

  return models.flat();
}

async function readEvidence(task: RegisteredTask): Promise<Evidence> {
  const runIds = new Set(
    getTestCaseRunIds({ runsPerTestCase: MAX_RUNS_READ, testCases: task.testCases }),
  );

  const [outputs, compared] = await Promise.all([
    getAllOutputsForTask(task.id),
    readCompared(task),
  ]);

  const models = [...outputs.keys()].flatMap((modelId) => {
    const model = getModelById(modelId);

    return model && !onlyClassifies({ model, task }) ? [{ model, modelId }] : [];
  });

  const inputHashes = new Map(
    task.testCases.map((testCase) => [testCase.id, hashJson(testCase.userInput)]),
  );

  /** A run on a case whose input changed since doesn't speak for the case as it is now. */
  const onCurrentInput = (output: { caseInputHash?: string; testCaseId: string }) =>
    !output.caseInputHash ||
    output.caseInputHash === inputHashes.get(getBaseTestCaseId(output.testCaseId));

  const ran = await Promise.all(
    models.map(async ({ model, modelId }) => {
      const [saved, savedScores] = await Promise.all([
        getTaskResults(task.id, modelId, runIds),
        loadExistingScoredResults(task.id, modelId),
      ]);

      const currentOutputs = saved?.outputs.filter(onCurrentInput) ?? [];
      const currentIds = new Set(currentOutputs.map((output) => output.testCaseId));
      const results = saved?.results.filter((result) => currentIds.has(result.testCase.id)) ?? [];
      const scoredIds = new Set(results.map((result) => result.testCase.id));

      /**
       * A free code check scores every output it sees, so an output whose only score is a stale
       * code check ran before its case's expectations changed. Any other unscored output waits on
       * a paid judge, which runs only when asked and decides nothing, so the output alone shows
       * the model ran.
       */
      const staleCodeChecks = new Set(
        savedScores.flatMap((result) => (result.judge ? [] : [result.testCase.id])),
      );

      const runs = currentOutputs.filter(
        (output) => scoredIds.has(output.testCaseId) || !staleCodeChecks.has(output.testCaseId),
      );

      if (!saved || runs.length === 0) {
        return [];
      }

      const levels = new Set(
        runs.map((output) => output.generation?.reasoning ?? model.reasoning ?? "unknown"),
      );

      const runsPerCase = new Map<string, number>();

      for (const output of runs) {
        const caseId = getBaseTestCaseId(output.testCaseId);
        runsPerCase.set(caseId, (runsPerCase.get(caseId) ?? 0) + 1);
      }

      const reasoningKnown = !levels.has("unknown") && !levels.has("mixed") && levels.size === 1;

      return [
        {
          checked: countCheckedRight(results),
          gatewayModelId: model.gatewayModelId,
          kind: model.kind,
          modelId,
          reasoning: levels.size === 1 ? String([...levels][0]) : "mixed",
          reasoningKnown,
          runs: runs.length,
          runsPerCase,
          stats: getStatsFromResults({
            evalResults: { ...saved, outputs: currentOutputs, results, taskId: task.id },
            prices: GATEWAY_PRICES,
          }),
        },
      ];
    }),
  );

  return { compared, ran: ran.flat(), saved: models.map(({ model }) => model.gatewayModelId) };
}

/**
 * By model alone: until 11 Nov 2026 an eval of a plain model id ran at the task's own reasoning, so
 * a saved run's level can't be told from its id.
 */
function matches(entry: ModelRuns, model: ChainModel): boolean {
  return entry.gatewayModelId === model.model;
}

/** The saved variant at the chain's own reasoning when there is one, else the most-run one. */
function findVariant(ran: ModelRuns[], model: ChainModel): ModelRuns | undefined {
  const variants = ran.filter((entry) => matches(entry, model)).toSorted((a, b) => b.runs - a.runs);

  return variants.find((entry) => entry.reasoning === model.reasoning) ?? variants[0];
}

/**
 * A classified run is right only when its label is and every code check gave full marks: a goal
 * reading on the right route can still drop the specialty the learner typed.
 */
function countCheckedRight(results: EvalResult[]): ModelRuns["checked"] {
  const classified = results.filter((result) => result.classification);

  const right = classified.filter(
    (result) =>
      result.classification?.expected === result.classification?.predicted &&
      (result.steps ?? []).every((step) => step.score === FULL_MARKS),
  );

  return { right: right.length, total: classified.length };
}

function describe(entry: ModelRuns): string {
  const { costPer1000Runs, latency } = entry.stats;
  const { right, total } = entry.checked;
  const quality = total > 0 ? `${right}/${total} right` : `${entry.runs} runs`;

  return `${entry.modelId} (${entry.reasoning}): ${quality}, ${formatDollars(costPer1000Runs)}/1k, ${formatMeasuredSeconds(latency, "p50")} p50`;
}

/** Only waits measured at the production tier compare one model's speed with another's. */
function learnerP50(stats: TaskStats): number | null {
  return stats.latency && !stats.latency.measuredAt ? stats.latency.p50 : null;
}

function rightShare({ right, total }: ModelRuns["checked"]): number {
  return total > 0 ? right / total : 0;
}

/** As right, cheap and fast as the other model, or worse by no more than a newer model may be. */
function isAtMostSlightlyWorse({
  model,
  rival,
  task,
}: {
  model: ModelRuns;
  rival: ModelRuns;
  task: RegisteredTask;
}): boolean {
  const missesMore = (rightShare(rival.checked) - rightShare(model.checked)) * 100;
  const cost = model.stats.costPer1000Runs ?? Infinity;
  const rivalCost = rival.stats.costPer1000Runs ?? 0;
  const wait = learnerP50(model.stats);
  const rivalWait = learnerP50(rival.stats);

  return (
    missesMore <= COMPARISON_TRADES[task.priorities.distribution].majorIncreasePer100 + ROUNDING &&
    isAtMostSlight(cost - rivalCost, rivalCost) &&
    ((!task.latencyBudget && task.priorities.first !== "latency") ||
      wait === null ||
      rivalWait === null ||
      isAtMostSlight(wait - rivalWait, rivalWait))
  );
}

/** A tie on quality goes to the faster model when it costs no more. */
function isFasterForNoMore({ ours, theirs }: { ours: TaskStats; theirs: TaskStats }): boolean {
  return (
    (theirs.costPer1000Runs ?? Infinity) <= (ours.costPer1000Runs ?? 0) &&
    (learnerP50(theirs) ?? Infinity) < (learnerP50(ours) ?? 0)
  );
}

/**
 * What the task's comparison trade takes from a rival whose verdicts were checked by code. The
 * task's latency budget bounds the wait; within it, a slower rival that's more right still wins.
 */
function tradeTakes({
  ours,
  task,
  theirs,
}: {
  ours: ModelRuns;
  task: RegisteredTask;
  theirs: ModelRuns;
}): boolean {
  if (meetsLatencyBudget({ budget: task.latencyBudget, latency: theirs.stats.latency }) === false) {
    return false;
  }

  if (isNewerModel(theirs.gatewayModelId, ours.gatewayModelId)) {
    if (isAtMostSlightlyWorse({ model: theirs, rival: ours, task })) {
      return true;
    }
  } else if (
    isNewerModel(ours.gatewayModelId, theirs.gatewayModelId) &&
    meetsLatencyBudget({ budget: task.latencyBudget, latency: ours.stats.latency }) !== false &&
    isAtMostSlightlyWorse({ model: ours, rival: theirs, task })
  ) {
    return false;
  }

  const accuracyGap = rightShare(theirs.checked) - rightShare(ours.checked);
  const trade = COMPARISON_TRADES[task.priorities.distribution];

  const costShareSaved =
    1 - (theirs.stats.costPer1000Runs ?? Infinity) / (ours.stats.costPer1000Runs ?? 0);

  if (accuracyGap !== 0) {
    const worthIt = task.priorities.first === "quality" || costShareSaved >= 0;
    return accuracyGap > 0 && (worthIt || accuracyGap * 100 > trade.majorIncreasePer100);
  }

  if (isFasterForNoMore({ ours: ours.stats, theirs: theirs.stats })) {
    return true;
  }

  if (task.priorities.first === "latency" && trade.saveSeconds !== null) {
    return (
      (learnerP50(ours.stats) ?? 0) - (learnerP50(theirs.stats) ?? Infinity) >= trade.saveSeconds
    );
  }

  return costShareSaved >= trade.saveCostShare;
}

/**
 * A code-checked rival of the same kind, run at least twice per case, that the trade takes: more
 * right than the default by more than the trade lets a cheaper model miss (any gain when quality
 * comes first or the rival costs no more), as right and faster for no more, or as right and saving
 * the trade's share of the cost, or its seconds when the learner waits, within the task's latency
 * budget. A newer rival is a lead when it's no more than slightly worse, and an older one only when
 * the default is more than slightly worse. Judge scores never decide, so other tasks get no such
 * lead.
 */
function isLead({
  defaultModel,
  rival,
  task,
}: {
  defaultModel: ModelRuns;
  rival: ModelRuns;
  task: RegisteredTask;
}): boolean {
  const comparable =
    defaultModel.checked.total > 0 &&
    rival.kind === defaultModel.kind &&
    task.testCases.every((testCase) => (rival.runsPerCase.get(testCase.id) ?? 0) >= 2);

  return comparable && tradeTakes({ ours: defaultModel, task, theirs: rival });
}

function auditChain({
  chain,
  evidence,
  task,
}: {
  chain: Chain;
  evidence: Evidence;
  task: RegisteredTask;
}): { findings: string[]; oneRunDefault: boolean } {
  const { compared, ran, saved } = evidence;

  const current = new Set([
    ...compared.map((entry) => entry.model),
    ...ran.map((entry) => entry.gatewayModelId),
  ]);

  const unevaluated = chain.models.flatMap(({ model, reasoning }) => {
    const comparisons = compared.filter((entry) => entry.model === model);

    if (comparisons.some((entry) => entry.reasoning === reasoning)) {
      return [];
    }

    if (comparisons.length > 0 && !ran.some((entry) => entry.gatewayModelId === model)) {
      return [
        `compared only at ${[...new Set(comparisons.map((entry) => entry.reasoning))].join(", ")} reasoning, while the chain sends ${reasoning}: ${model}`,
      ];
    }

    if (current.has(model)) {
      const variants = ran.filter((entry) => entry.gatewayModelId === model);

      const otherLevelsOnly =
        variants.length > 0 &&
        variants.every((entry) => entry.reasoningKnown && entry.reasoning !== reasoning);

      return otherLevelsOnly
        ? [
            `run only at ${variants.map((entry) => entry.reasoning).join(", ")} reasoning, while the chain sends ${reasoning} (a lead only if that isn't the model's own default): ${model}`,
          ]
        : [];
    }

    return saved.includes(model)
      ? [`only stale runs here, from before its cases or expectations changed: ${model}`]
      : [`never run here: ${model}`];
  });

  const providers = new Set(chain.models.map(({ model }) => model.split("/")[0]));

  const oneProvider =
    !task.output && providers.size === 1
      ? [`every model in the chain is from ${[...providers].join("")}: an outage stops the task`]
      : [];

  const missingFamilies = task.output
    ? []
    : FAMILIES.filter((family) => ![...current].some((model) => model.startsWith(`${family}/`)));

  const [defaultEntry] = chain.models;
  const defaultModel = defaultEntry ? findVariant(ran, defaultEntry) : undefined;

  const leads = defaultModel
    ? ran
        .filter(
          (rival) =>
            rival.gatewayModelId !== defaultModel.gatewayModelId &&
            isLead({ defaultModel, rival, task }),
        )
        .map((rival) => {
          const inChain = chain.models.some((model) => matches(rival, model));
          const newer = isNewerModel(rival.gatewayModelId, defaultModel.gatewayModelId);
          return `compare ${describe(rival)}${newer ? " (newer)" : ""}${inChain ? " (in the chain)" : ""} with the default, ${describe(defaultModel)}`;
        })
    : [];

  return {
    findings: [
      ...oneProvider,
      ...unevaluated,
      ...(missingFamilies.length > 0 ? [`no current runs from ${missingFamilies.join(", ")}`] : []),
      ...leads,
    ],
    oneRunDefault: Boolean(
      defaultModel &&
      task.testCases.some((testCase) => (defaultModel.runsPerCase.get(testCase.id) ?? 0) < 2),
    ),
  };
}

/**
 * An eval that imports another AI task's module, for a helper or a later step, doesn't audit that
 * task's chain when the task has an eval of its own.
 */
function isOwnChain({
  chain,
  evalIds,
  task,
}: {
  chain: Chain;
  evalIds: ReadonlySet<string>;
  task: RegisteredTask;
}): boolean {
  const name = path.basename(chain.aiTask);
  return task.id === name || task.id.startsWith(`${name}-`) || !evalIds.has(name);
}

async function auditTask(task: RegisteredTask, evalIds: ReadonlySet<string>) {
  const imported = await readChains(task.id);
  const chains = imported.filter((chain) => isOwnChain({ chain, evalIds, task }));

  if (chains.length === 0) {
    return { aiTasks: [], oneRunDefault: false, report: null, taskId: task.id };
  }

  const evidence = await readEvidence(task);
  const audits = chains.map((chain) => ({ chain, ...auditChain({ chain, evidence, task }) }));

  const findings = audits.flatMap(({ chain, findings: chainFindings }) =>
    chainFindings.map((finding) => `  - ${chains.length > 1 ? `${chain.aiTask}: ` : ""}${finding}`),
  );

  const header = `- ${task.id} (${chains.map((chain) => chain.models.map((model) => model.model).join(" → ")).join("; ")})`;

  return {
    aiTasks: chains.map((chain) => chain.aiTask),
    oneRunDefault: audits.some((audit) => audit.oneRunDefault),
    report: findings.length > 0 ? [header, ...findings].join("\n") : null,
    taskId: task.id,
  };
}

/** Runs on this many cases, or on every case the older model has, count as a check. */
const CASES_IN_A_CHECK = 10;

/** A saved comparison settles a newer model even after its cases changed: the choice was looked at. */
async function describeGap({
  newer,
  older,
  task,
}: {
  newer: string;
  older: string;
  task: RegisteredTask;
}): Promise<string | null> {
  const [compared, { ran }] = await Promise.all([
    readCompared(task, { stale: true }),
    readEvidence(task),
  ]);

  const countCases = (model: string) =>
    new Set(
      ran
        .filter((entry) => entry.gatewayModelId === model)
        .flatMap((entry) => [...entry.runsPerCase.keys()]),
    ).size;

  const cases = countCases(newer);
  const enough = Math.min(CASES_IN_A_CHECK, countCases(older) || CASES_IN_A_CHECK);

  return cases >= enough || compared.some((entry) => entry.model === newer)
    ? null
    : `${newer} on ${task.id} (${cases} of ${task.testCases.length} cases)`;
}

/** Every production file that names a model with a newer one from its maker still unchecked there. */
async function findNewerModelGaps(tasks: RegisteredTask[]): Promise<string[]> {
  const [named, evals] = await Promise.all([
    findNamedModels(),
    Promise.all(tasks.map(async (task) => ({ files: await readModelFiles(task.id), task }))),
  ]);

  async function describeNamed({ file, model, newer }: NamedModel): Promise<string[]> {
    const own = evals.filter(({ files }) => files.has(file));

    if (own.length === 0) {
      return [`- ${file}: ${model} → ${newer.join(", ")} (no eval imports this file)`];
    }

    const gaps = await Promise.all(
      own.flatMap(({ task }) =>
        newer.map((entry) => describeGap({ newer: entry, older: model, task })),
      ),
    );

    const open = gaps.filter((gap) => gap !== null);
    return open.length > 0 ? [`- ${file}: ${model} → ${open.join("; ")}`] : [];
  }

  const lines = await Promise.all(named.map((entry) => describeNamed(entry)));
  return lines.flat();
}

/** AI tasks with a chain that no eval calls. */
async function findUnevaluated(evaluated: ReadonlySet<string>): Promise<string[]> {
  const files = await readdir(AI_TASKS_DIR, { recursive: true });

  const unevaluated = await Promise.all(
    files
      .filter((file) => file.endsWith(".ts") && !file.includes(".test."))
      .map(async (file) => {
        const aiTask = file.replace(/\.ts$/u, "");
        const source = await readFile(path.join(AI_TASKS_DIR, file), "utf8");
        return readChain(source) && !evaluated.has(aiTask) ? [aiTask] : [];
      }),
  );

  return unevaluated.flat().toSorted();
}

async function main() {
  const tasks = TASK_GROUPS.flatMap((group) => group.tasks);
  await pullSavedResults(...tasks.map((task) => taskResults(task.id)));

  const evalIds = new Set(tasks.map((task) => task.id));
  const audits = await Promise.all(tasks.map((task) => auditTask(task, evalIds)));
  const unevaluated = await findUnevaluated(new Set(audits.flatMap((audit) => audit.aiTasks)));
  const newerModelGaps = await findNewerModelGaps(tasks);
  const oneRun = audits.filter((audit) => audit.oneRunDefault).map((audit) => audit.taskId);

  process.stdout.write(
    [
      "Leads, not verdicts: settle each with a model check (.agents/skills/zoonk-model-check).",
      "",
      ...audits.flatMap((audit) => (audit.report ? [audit.report] : [])),
      "",
      "Newer models from the same maker, for about the same price or less, not yet checked where the older one runs:",
      ...(newerModelGaps.length > 0 ? newerModelGaps : ["none"]),
      "",
      `Defaults with fewer than two runs per case, so a miss that comes and goes can hide: ${oneRun.join(", ") || "none"}.`,
      `AI tasks with a model chain that no eval calls: ${unevaluated.join(", ") || "none"}.`,
      "",
    ].join("\n"),
  );
}

await main();
