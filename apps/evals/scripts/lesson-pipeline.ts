import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  type AiGeneration,
  registerAiGenerationSink,
} from "@zoonk/ai/provenance/ai-generation-sink";
import { type LessonSpecParams, generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import {
  type LessonSpec,
  SIMULATION_TEMPLATE,
  getInstrumentScreens,
  toReadingSpec,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import {
  getLessonWriterModel,
  writeLessonDraft,
} from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import {
  describeActivityTemplates,
  listPlannerTemplates,
} from "@zoonk/core/library/activities/writer-templates";
import { toWrittenSpec } from "@zoonk/core/library/lessons/_utils/instrument-screens";
import { readLessonScreen } from "@zoonk/core/library/quality/lesson-cold-read-check";
import {
  type FailedInstrument,
  writeLessonInstruments,
} from "@zoonk/core/library/quality/lesson-instruments";
import {
  type LessonGateProblem,
  type LessonWritingContext,
  finishLessonReview,
  prepareLessonReview,
  reviewLesson,
  runLessonQualityGate,
} from "@zoonk/core/library/quality/lesson-quality-gate";
import { repairWrittenLesson } from "@zoonk/core/library/quality/lesson-repairs";
import { formatThematicMapIds } from "@zoonk/core/library/quality/map-visuals";

/**
 * Runs the written-lesson pipeline production runs, end to end, on frozen inputs from real lessons:
 * plan, write the reading lesson, code checks, one fix, then in the background the instruments
 * (written, proved, one rewrite), the review of the version with them and its fix. It records what
 * each stage found and what it cost, so a change to planning or writing is measured against the
 * same lessons. Runs saved before instruments became their own step have no `instruments`.
 */

const root = fileURLToPath(new URL("../", import.meta.url));
const CASES_FILE = join(root, "datasets/lesson-pipeline/cases.json");
const RESULTS_DIR = join(root, "eval-results/lesson-pipeline");

type PipelineInput = Omit<LessonSpecParams, "activityTemplates">;

type PipelineCase = {
  id: string;
  /** What the case stands for in the measurements: a subject, or a control that must not regress. */
  subject: string;
  control: boolean;
  origin: "production" | "eval";
  lessonId: string | null;
  input: PipelineInput;
};

type StageCost = { calls: number; costUsd: number; latencyMs: number };

/** Runs saved before minor problems were recorded have no `minor`. */
type GateSummary = { codes: string[]; minor?: string[]; problems: LessonGateProblem[] };

type ColdReadSummary = { reads: number; coldFailed: number; solves: number; mismatched: number };

type InstrumentsSummary = {
  planned: { index: number; template: string }[];
  firstFailed: FailedInstrument[];
  failed: FailedInstrument[];
  rewritten: boolean;
  /** The version with them couldn't pass its review, so the reading lesson was reviewed instead. */
  fellBack: boolean;
};

type PipelineRun = {
  caseId: string;
  run: number;
  startedAt: string;
  outcome: "published" | "heldBack" | "reviewHeldBack" | "failed" | "planned";
  failure: { stage: string; message: string } | null;
  stages: Record<string, StageCost>;
  costUsd: number;
  firstLessonMs: number | null;
  spec: LessonSpec | null;
  splitInto: number;
  firstCode: GateSummary | null;
  fixedCode: GateSummary | null;
  review: GateSummary | null;
  coldRead: ColdReadSummary | null;
  fixedReview: GateSummary | null;
  instruments?: InstrumentsSummary | null;
  /** The lesson with every instrument that passed in place, so a run's screens can be read. */
  instrumented?: WrittenLesson | null;
  /** When the version with its instruments was settled, from the run's start. */
  instrumentsMs?: number | null;
  lesson: WrittenLesson | null;
};

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    case: { multiple: true, type: "string" },
    "force-simulation": { default: false, type: "boolean" },
    from: { type: "string" },
    "instruments-only": { default: false, type: "boolean" },
    label: { multiple: true, type: "string" },
    "limit-usd": { default: "3", type: "string" },
    "plan-only": { default: false, type: "boolean" },
    runs: { default: "1", type: "string" },
  },
});

const CONCURRENT_RUNS = 4;

const stageStore = new AsyncLocalStorage<{ stage: string; stages: Record<string, StageCost> }>();
let budgetSpent = 0;

registerAiGenerationSink("lesson-pipeline", (generation: AiGeneration) => {
  const store = stageStore.getStore();

  if (!store || generation.pending) {
    return;
  }

  const cost = generation.provenance.costUsd ?? 0;

  for (const key of [store.stage, `task:${generation.task}`]) {
    const entry = store.stages[key] ?? { calls: 0, costUsd: 0, latencyMs: 0 };

    store.stages[key] = {
      calls: entry.calls + 1,
      costUsd: entry.costUsd + cost,
      latencyMs: entry.latencyMs + generation.provenance.latencyMs,
    };
  }

  budgetSpent += cost;
});

function toContext({
  input,
  spec,
}: {
  input: PipelineInput;
  spec: LessonSpec;
}): LessonWritingContext {
  return {
    activityTemplates: describeActivityTemplates(
      spec.screens.flatMap((screen) => screen.activityTemplate ?? []),
    ),
    chapterLessons: input.chapterLessons ?? [],
    chapterTitle: input.chapterTitle,
    country: input.country,
    courseTitle: input.courseTitle,
    data: input.data?.length ? input.data : undefined,
    exams: input.exams ?? [],
    language: input.language,
    level: input.level,
    material: input.material,
    practitioner: input.practitioner,
    setup: input.setup,
    shortAnswers: Boolean(input.shortAnswers),
    sources: input.sources,
    spec,
    thematicMaps: spec.screens.some((screen) => screen.visualKind === "map")
      ? formatThematicMapIds()
      : undefined,
  };
}

function summarizeGate(gate: {
  blocking: LessonGateProblem[];
  minor?: LessonGateProblem[];
}): GateSummary {
  return {
    codes: gate.blocking.map((problem) => problem.code ?? problem.source),
    minor: (gate.minor ?? []).map((problem) => problem.code ?? problem.source),
    problems: gate.blocking,
  };
}

async function inStage<T>(
  stages: Record<string, StageCost>,
  stage: string,
  work: () => Promise<T>,
): Promise<T> {
  const started = Date.now();
  const result = await stageStore.run({ stage, stages }, work);
  const entry = stages[stage] ?? { calls: 0, costUsd: 0, latencyMs: 0 };

  stages[stage] = { ...entry, latencyMs: Math.max(entry.latencyMs, Date.now() - started) };

  return result;
}

async function fixLesson({
  context,
  lesson,
  problems,
  stages,
  stage,
  writerModel,
}: {
  context: LessonWritingContext;
  lesson: WrittenLesson;
  problems: LessonGateProblem[];
  stages: Record<string, StageCost>;
  stage: string;
  writerModel: string;
}): Promise<WrittenLesson> {
  const fix = await inStage(stages, stage, () =>
    fixLessonDraft({
      ...context,
      lesson,
      model: writerModel,
      problems: problems.map((problem) => ({
        ...problem,
        source: problem.source === "code" ? "check" : "review",
      })),
    }),
  );

  return repairWrittenLesson({
    language: context.language,
    lesson: fix.data.lesson,
    spec: context.spec,
  });
}

/** `saved`: the same case's run under `--from`, whose plan it keeps instead of planning again. */
type CaseRun = {
  result: PipelineRun;
  saved: PipelineRun | null;
  stages: Record<string, StageCost>;
  started: number;
};

/**
 * `context` is the reading lesson's; `planned` the whole plan's, instruments included. `reused`: the
 * published reading lesson came from the `--from` run, so its code checks already passed.
 */
type Written = {
  context: LessonWritingContext;
  lesson: WrittenLesson;
  planned: LessonWritingContext;
  reused: boolean;
  writerModel: string;
};

function newRun(testCase: PipelineCase, run: number, saved: PipelineRun | null): CaseRun {
  const stages: Record<string, StageCost> = {};
  const started = Date.now();

  return {
    result: {
      caseId: testCase.id,
      coldRead: null,
      costUsd: 0,
      failure: null,
      firstCode: null,
      firstLessonMs: null,
      fixedCode: null,
      fixedReview: null,
      instruments: null,
      instrumentsMs: null,
      lesson: null,
      outcome: "failed",
      review: null,
      run,
      spec: null,
      splitInto: 0,
      stages,
      startedAt: new Date(started).toISOString(),
    },
    saved,
    stages,
    started,
  };
}

/**
 * Measures the simulation writer where the planner chose another decision: the first decision runs
 * as a simulation, its way backs reopen it, a `slots` activity after it is the learner's rule in it, and
 * the first check after them is its twist.
 */
function forceSimulation(spec: LessonSpec): LessonSpec {
  const decision = spec.screens.findIndex((screen) => screen.kind === "decision");

  if (decision === -1) {
    return spec;
  }

  const reopens = (index: number) =>
    spec.screens[index]?.kind === "wayBack" && spec.screens[index]?.decision === decision;

  const lastWayBack = spec.screens.findLastIndex((_, index) => reopens(index));

  const twist = spec.screens.findIndex(
    (screen, index) => screen.kind === "check" && index > Math.max(decision, lastWayBack),
  );

  return {
    ...spec,
    screens: spec.screens.map((screen, index) => {
      if (index === decision || reopens(index)) {
        return { ...screen, activityTemplate: SIMULATION_TEMPLATE, visualKind: "template" };
      }

      const rule =
        screen.kind === "activity" && screen.activityTemplate === "slots" && index > decision;

      return index === twist || rule
        ? { ...screen, activityTemplate: SIMULATION_TEMPLATE, decision, visualKind: "template" }
        : screen;
    }),
  };
}

async function plan(
  testCase: PipelineCase,
  { result, saved, stages }: CaseRun,
): Promise<LessonSpec> {
  if (saved?.spec) {
    const spec = values["force-simulation"] ? forceSimulation(saved.spec) : saved.spec;
    result.spec = spec;
    result.splitInto = saved.splitInto;
    return spec;
  }

  const planned = await inStage(stages, "spec", () =>
    generateLessonSpec({ ...testCase.input, activityTemplates: listPlannerTemplates() }),
  );

  const [first] = planned.data.lessons;
  result.splitInto = planned.data.lessons.length;

  if (!first) {
    throw new Error("The planner returned no lesson.");
  }

  const spec = values["force-simulation"] ? forceSimulation(first) : first;
  result.spec = spec;
  return spec;
}

async function planAndWrite(testCase: PipelineCase, caseRun: CaseRun): Promise<Written> {
  const { result, stages } = caseRun;
  const spec = await plan(testCase, caseRun);

  const whole = toContext({ input: testCase.input, spec });
  const context = toContext({ input: testCase.input, spec: toReadingSpec(spec) });
  const writerModel = getLessonWriterModel({ reuse: "bounded" });
  const { saved } = caseRun;

  if (saved?.lesson && saved.outcome === "published" && !saved.fixedReview) {
    result.lesson = saved.lesson;
    return { context, lesson: saved.lesson, planned: whole, reused: true, writerModel };
  }

  const draft = await inStage(stages, "write", () =>
    writeLessonDraft({ ...context, model: writerModel }),
  );

  const lesson = repairWrittenLesson({
    language: context.language,
    lesson: draft.data,
    spec: context.spec,
  });

  result.lesson = lesson;

  return { context, lesson, planned: whole, reused: false, writerModel };
}

/** The checks a learner waits on: code checks and one fix. Null when the lesson is held back. */
async function passCodeChecks(
  { context, lesson, writerModel }: Written,
  { result, stages }: CaseRun,
): Promise<WrittenLesson | null> {
  const first = await runLessonQualityGate({ context, lesson });
  result.firstCode = summarizeGate(first);

  if (first.blocking.length === 0) {
    return lesson;
  }

  const fixed = await fixLesson({
    context,
    lesson,
    problems: first.blocking,
    stage: "codeFix",
    stages,
    writerModel,
  });

  result.lesson = fixed;

  const rechecked = await runLessonQualityGate({
    allowActivityFallback: true,
    context,
    lesson: fixed,
  });

  result.fixedCode = summarizeGate(rechecked);

  return rechecked.blocking.length === 0 ? fixed : null;
}

/** The instruments, after the reading lesson publishes: written, proved, the failures once more. */
async function addInstruments(
  { lesson, planned, writerModel }: Written,
  { result, stages }: CaseRun,
): Promise<WrittenLesson | null> {
  const indexes = getInstrumentScreens(planned.spec);

  if (indexes.length === 0) {
    return null;
  }

  const gate = { context: planned, sources: [], writerModel };

  const first = await inStage(stages, "instruments", () =>
    writeLessonInstruments({ base: lesson, gate, lesson }),
  );

  const final =
    first.failed.length > 0
      ? await inStage(stages, "instruments", () =>
          writeLessonInstruments({
            base: lesson,
            failed: first.failed,
            gate,
            lesson: first.lesson,
            model: first.writer.model,
          }),
        )
      : first;

  result.instruments = {
    failed: final.failed,
    fellBack: false,
    firstFailed: first.failed,
    planned: indexes.map((index) => ({
      index,
      template: planned.spec.screens[index]?.activityTemplate ?? "",
    })),
    rewritten: first.failed.length > 0,
  };

  result.instrumented = final.lesson;

  return final.failed.length === indexes.length ? null : final.lesson;
}

async function reviewVersion(input: Parameters<typeof prepareLessonReview>[0]) {
  const { code, reads, reviewer } = await prepareLessonReview(input);

  const [review, results] = await Promise.all([
    reviewLesson(reviewer),
    Promise.all(reads.map((read) => readLessonScreen(read))),
  ]);

  return finishLessonReview({
    code,
    fixed: input.allowActivityFallback,
    reads: results,
    reviewer: review,
  });
}

/** The background review after publishing: the reviewer, the cold read, one fix and a recheck. */
async function passReview(
  { context, lesson, writerModel }: Written,
  { result, stages }: CaseRun,
  { codeChecked = false }: { codeChecked?: boolean } = {},
): Promise<boolean> {
  const reviewed = await inStage(stages, "review", () =>
    reviewVersion({ context, lesson, writerModel }),
  );

  const problems = reviewed.blocking.filter(
    (problem) => problem.source === "review" || !codeChecked,
  );

  result.review = summarizeGate({ blocking: problems, minor: reviewed.minor });
  result.coldRead = reviewed.coldRead;

  if (problems.length === 0) {
    return true;
  }

  const fixed = await fixLesson({
    context,
    lesson,
    problems,
    stage: "reviewFix",
    stages,
    writerModel,
  });

  result.lesson = fixed;

  const recheck = await inStage(stages, "review", () =>
    reviewVersion({ allowActivityFallback: true, context, lesson: fixed, writerModel }),
  );

  result.fixedReview = summarizeGate(recheck);

  return recheck.blocking.length === 0;
}

/** What runs after the reading lesson publishes: its instruments, then the review. */
async function settleInBackground({
  caseRun,
  input,
  reading,
}: {
  caseRun: CaseRun;
  input: PipelineInput;
  reading: Written;
}): Promise<PipelineRun["outcome"]> {
  const { result } = caseRun;
  const instrumented = await addInstruments(reading, caseRun);

  if (instrumented) {
    const spec = toWrittenSpec({ lesson: instrumented, spec: reading.planned.spec });
    const version = { ...reading, context: toContext({ input, spec }), lesson: instrumented };
    const passed = await passReview(version, caseRun, { codeChecked: true });
    result.instrumentsMs = Date.now() - caseRun.started;

    if (passed) {
      return "published";
    }

    if (result.instruments) {
      result.instruments.fellBack = true;
    }
  }

  return (await passReview(reading, caseRun)) ? "published" : "reviewHeldBack";
}

async function runCase(
  testCase: PipelineCase,
  run: number,
  saved: PipelineRun | null,
): Promise<PipelineRun> {
  const caseRun = newRun(testCase, run, saved);
  const { result, stages } = caseRun;

  try {
    if (values["plan-only"]) {
      await plan(testCase, caseRun);
      result.outcome = "planned";
      return result;
    }

    const written = await planAndWrite(testCase, caseRun);
    const published = written.reused ? written.lesson : await passCodeChecks(written, caseRun);

    if (!published) {
      result.outcome = "heldBack";
      return result;
    }

    result.firstLessonMs = written.reused ? null : Date.now() - caseRun.started;

    if (values["instruments-only"]) {
      await addInstruments({ ...written, lesson: published }, caseRun);
      result.outcome = "published";
      return result;
    }

    result.outcome = await settleInBackground({
      caseRun,
      input: testCase.input,
      reading: { ...written, lesson: published },
    });

    return result;
  } catch (error) {
    result.failure = {
      message: error instanceof Error ? error.message.slice(0, 500) : String(error),
      stage: Object.keys(stages).findLast((key) => !key.startsWith("task:")) ?? "spec",
    };

    return result;
  } finally {
    result.costUsd = Object.entries(stages)
      .filter(([key]) => !key.startsWith("task:"))
      .reduce((sum, [, entry]) => sum + entry.costUsd, 0);
  }
}

async function readRuns(label: string): Promise<PipelineRun[]> {
  const file = join(RESULTS_DIR, `${label}.json`);
  return existsSync(file) ? (JSON.parse(await readFile(file, "utf8")) as PipelineRun[]) : [];
}

async function saveRuns(label: string, runs: PipelineRun[]) {
  await mkdir(RESULTS_DIR, { recursive: true });
  await writeFile(join(RESULTS_DIR, `${label}.json`), `${JSON.stringify(runs, null, 1)}\n`);
}

function print(line: string) {
  process.stdout.write(`${line}\n`);
}

function describeRun(run: PipelineRun): string {
  const failure = run.failure
    ? ` (${run.failure.stage}: ${run.failure.message.slice(0, 120)})`
    : "";

  const firstCode = run.firstCode?.codes.join(",") || "pass";

  return `${run.caseId}#${run.run}: ${run.outcome}${failure}, $${run.costUsd.toFixed(3)}, first code ${firstCode}, review ${run.review?.problems.length ?? "-"}; spent $${budgetSpent.toFixed(2)}`;
}

type Todo = { run: number; saved: PipelineRun | null; testCase: PipelineCase };

/** One worker takes the next run until none is left or the budget is spent. */
async function drain({
  label,
  limitUsd,
  results,
  todo,
}: {
  label: string;
  limitUsd: number;
  results: PipelineRun[];
  todo: Todo[];
}): Promise<void> {
  const next = budgetSpent < limitUsd ? todo.shift() : undefined;

  if (!next) {
    return;
  }

  const run = await runCase(next.testCase, next.run, next.saved);
  results.push(run);
  await saveRuns(label, results);
  print(describeRun(run));

  await drain({ label, limitUsd, results, todo });
}

async function runPipeline() {
  const [label] = values.label ?? [];

  if (!label) {
    throw new Error("Name the run with --label.");
  }

  const cases = JSON.parse(await readFile(CASES_FILE, "utf8")) as PipelineCase[];
  const wanted = values.case ?? [];

  const selected = cases.filter(
    (testCase) => wanted.length === 0 || wanted.some((id) => testCase.id.includes(id)),
  );

  const saved = await readRuns(label);
  const from = values.from ? await readRuns(values.from) : null;

  const done = new Set(
    saved.filter((run) => run.outcome !== "failed").map((run) => `${run.caseId}#${run.run}`),
  );

  const todo = selected.flatMap((testCase) =>
    Array.from({ length: Number(values.runs) }, (_, index) => {
      const run = index + 1;
      const earlier = from?.find((entry) => entry.caseId === testCase.id && entry.run === run);
      return { run, saved: earlier ?? null, testCase };
    }).filter(
      ({ run, saved: earlier }) => !done.has(`${testCase.id}#${run}`) && (!from || earlier?.spec),
    ),
  );

  const limitUsd = Number(values["limit-usd"]);
  print(`${todo.length} runs to do, stopping past $${limitUsd}.`);

  const results = saved.filter((run) => done.has(`${run.caseId}#${run.run}`));

  await Promise.all(
    Array.from({ length: CONCURRENT_RUNS }, () => drain({ label, limitUsd, results, todo })),
  );
}

function percent(count: number, total: number): string {
  return total === 0 ? "-" : `${Math.round((100 * count) / total)}% (${count}/${total})`;
}

function median(numbers: number[]): number {
  const sorted = numbers.toSorted((a, b) => a - b);
  return sorted.length === 0 ? 0 : (sorted[Math.floor((sorted.length - 1) / 2)] ?? 0);
}

function countBy<T>(items: readonly T[], key: (item: T) => string[]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const item of items) {
    for (const name of new Set(key(item))) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }

  return counts;
}

function formatCounts(counts: Map<string, number>): string {
  return (
    [...counts]
      .toSorted((a, b) => b[1] - a[1])
      .map(([name, count]) => `${name} ${count}`)
      .join(", ") || "none"
  );
}

function describeGates(runs: readonly PipelineRun[]): string[] {
  const finished = runs.filter((run) => run.firstCode !== null);
  const firstPass = finished.filter((run) => run.firstCode?.problems.length === 0);
  const codeFixed = finished.filter((run) => run.fixedCode?.problems.length === 0);
  const reviewed = runs.filter((run) => run.review !== null);
  const failed = runs.filter((run) => run.failure !== null);

  return [
    `whole-response failures: ${percent(failed.length, runs.length)} ${failed.map((run) => `${run.caseId}@${run.failure?.stage}`).join(" ")}`,
    `code checks pass first time: ${percent(firstPass.length, finished.length)}`,
    `pass after one fix: ${percent(codeFixed.length, finished.length - firstPass.length)}`,
    `held back (fallback): ${percent(runs.filter((run) => run.outcome === "heldBack").length, runs.length)}`,
    `review passes first time: ${percent(reviewed.filter((run) => run.review?.problems.length === 0).length, reviewed.length)}`,
    `review held back after its fix: ${percent(runs.filter((run) => run.outcome === "reviewHeldBack").length, reviewed.length)}`,
    `blocking codes (runs): ${formatCounts(countBy(runs, (run) => [...(run.firstCode?.codes ?? []), ...(run.fixedCode?.codes ?? [])]))}`,
  ];
}

function describeSituations(runs: readonly PipelineRun[]): string[] {
  const planned = runs.filter((run) => run.spec !== null);
  const situated = planned.filter((run) => run.spec?.situation);

  const templates = countBy(
    planned.flatMap((run) =>
      (run.spec?.screens ?? []).filter((screen) => screen.kind === "decision"),
    ),
    (screen) => [screen.activityTemplate ?? "choice"],
  );

  const fallbacks = runs.filter((run) =>
    [run.firstCode, run.fixedCode].some((gate) => gate?.minor?.includes("situationFallback")),
  );

  const cold = runs.flatMap((run) => (run.coldRead ? [run.coldRead] : []));

  const total = (pick: (entry: ColdReadSummary) => number) =>
    cold.reduce((sum, entry) => sum + pick(entry), 0);

  return [
    `situation planned: ${percent(situated.length, planned.length)}; decisions by template: ${formatCounts(templates)}`,
    `decision fell back to a guess: ${percent(fallbacks.length, situated.length)}`,
    `cold read passes: ${percent(
      total((entry) => entry.reads - entry.coldFailed),
      total((entry) => entry.reads),
    )}`,
    `blind solve matches the key: ${percent(
      total((entry) => entry.solves - entry.mismatched),
      total((entry) => entry.solves),
    )}`,
  ];
}

function fateOf({ failed, firstFailed, index }: InstrumentsSummary & { index: number }) {
  if (failed.some((entry) => entry.index === index)) {
    return "left out";
  }

  return firstFailed.some((entry) => entry.index === index)
    ? "kept after rewrite"
    : "kept first time";
}

/** What happened to each planned instrument: kept first time, kept after its rewrite, or left out. */
function describeInstruments(runs: readonly PipelineRun[]): string[] {
  const staged = runs.flatMap((run) => (run.instruments ? [run.instruments] : []));

  if (staged.length === 0) {
    return [];
  }

  const fates = staged.flatMap((entry) =>
    entry.planned.map(({ index, template }) => ({ fate: fateOf({ ...entry, index }), template })),
  );

  const byTemplate = [...new Set(fates.map(({ template }) => template))].map((template) => {
    const own = fates.filter((fate) => fate.template === template);
    return `${template} ${formatCounts(countBy(own, ({ fate }) => [fate]))}`;
  });

  const toInstruments = runs.flatMap((run) =>
    typeof run.instrumentsMs === "number" ? [run.instrumentsMs / 1000] : [],
  );

  return [
    `instruments planned: ${fates.length} in ${staged.length} runs; ${formatCounts(countBy(fates, ({ fate }) => [fate]))}`,
    `instruments by template: ${byTemplate.join("; ")}`,
    `instruments rewritten in: ${percent(staged.filter((entry) => entry.rewritten).length, staged.length)} of runs; their version fell back to the reading lesson in review: ${percent(staged.filter((entry) => entry.fellBack).length, staged.length)}`,
    `time to the version with instruments: median ${median(toInstruments).toFixed(0)} s, max ${Math.max(0, ...toInstruments).toFixed(0)} s`,
  ];
}

const REPORTED_TASKS = [
  "lesson-spec",
  "lesson-writer",
  "lesson-fix",
  "lesson-activities",
  "lesson-quality-check",
  "lesson-cold-read",
] as const;

function describeCosts(runs: readonly PipelineRun[]): string[] {
  const costs = runs.map((run) => run.costUsd);

  const toFirst = runs.flatMap((run) =>
    run.firstLessonMs === null ? [] : [run.firstLessonMs / 1000],
  );

  const taskCost = (task: string) =>
    runs.reduce((sum, run) => sum + (run.stages[`task:${task}`]?.costUsd ?? 0), 0) /
    Math.max(1, runs.length);

  return [
    `cost per write: mean $${(costs.reduce((a, b) => a + b, 0) / Math.max(1, costs.length)).toFixed(3)}, median $${median(costs).toFixed(3)}`,
    `mean cost per write by task: ${REPORTED_TASKS.map((task) => `${task} $${taskCost(task).toFixed(3)}`).join(", ")}`,
    `time to first lesson: median ${median(toFirst).toFixed(0)} s, max ${Math.max(0, ...toFirst).toFixed(0)} s`,
  ];
}

function describeRow(run: PipelineRun): string {
  const fix = run.fixedCode ? run.fixedCode.codes.join(", ") || "pass" : "-";
  const review = `${run.review ? run.review.problems.length : "-"}${run.fixedReview ? ` → ${run.fixedReview.problems.length}` : ""}`;
  const first = run.firstLessonMs === null ? "-" : `${Math.round(run.firstLessonMs / 1000)} s`;
  const outcome = `${run.outcome}${run.failure ? ` (${run.failure.stage})` : ""}`;
  const situation = run.spec?.situation ? "yes" : "no";

  return `| ${run.caseId}#${run.run} | ${situation} | ${outcome} | ${run.firstCode?.codes.join(", ") || "pass"} | ${fix} | ${review} | $${run.costUsd.toFixed(3)} | ${first} |`;
}

function reportLabel(label: string, runs: readonly PipelineRun[]) {
  const sorted = runs.toSorted((a, b) => a.caseId.localeCompare(b.caseId) || a.run - b.run);

  print(
    [
      `\n## ${label}: ${runs.length} runs`,
      ...describeGates(runs),
      ...describeSituations(runs),
      ...describeInstruments(runs),
      ...describeCosts(runs),
      "\n| case | situation | outcome | first code | fix | review | cost | first lesson |",
      "| --- | --- | --- | --- | --- | --- | --- | --- |",
      ...sorted.map((run) => describeRow(run)),
    ].join("\n"),
  );
}

async function report() {
  const labels = values.label ?? [];
  const runs = await Promise.all(labels.map((label) => readRuns(label)));

  labels.forEach((label, index) => {
    reportLabel(label, runs[index] ?? []);
  });
}

const [command] = positionals;

if (command === "run") {
  await runPipeline();
} else if (command === "report") {
  await report();
} else {
  print(
    "Usage: eval:lesson-pipeline run --label <name> [--case <id>] [--runs n] [--limit-usd n] [--from <label> --instruments-only] | report --label <name>...",
  );
}
