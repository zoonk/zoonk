/* oxlint-disable no-console -- This CLI reports what each replay of a reading would save. */
import { spawnSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { type BlueprintContent } from "@zoonk/core/library/exams/blueprint-contract";
import { previewBlueprintUpdate } from "@zoonk/core/library/exams/blueprint-update";
import {
  type BlueprintReading,
  assembleBlueprint,
  prepareBlueprintChecks,
} from "@zoonk/core/library/exams/extract-blueprint";
import { countFacts } from "@zoonk/core/library/exams/reading-merge";
import { readBlueprintContent } from "@zoonk/core/library/exams/save-exam-blueprint";
import { checkSourceFacts } from "@zoonk/core/library/sources/check-source-facts";
import { type ExamBlueprint } from "@zoonk/db";
import { runStaffCommand, wholeNumber } from "./_utils/staff";

const USAGE = `Usage: pnpm --filter evals eval:exam-reading <examBlueprintId> [--run <wrun id>] [--runs <n>] [--out <file>]

Replays production's last reading of a shared exam's notice through this checkout's code: it builds
the fact claims, checks them with the real checker (this spends), assembles the blueprint and merges
it over the blueprint production stores, as the next "Read notice again" would. The reading itself,
its written grading, the reading check and the domain shares come from the production run, so a
change to them needs a production re-read to show. Prints each replay and the stored blueprint.

  --run <wrun id>   the reading's workflow run; defaults to the last run that changed the stored
                    reading, and it must have read the notice production stores
  --runs <n>        replays, 4 by default: the checker rejects different claims each run
  --out <file>      also save each replay's saved content as JSON`;

const API_FOLDER = fileURLToPath(new URL("../../api/", import.meta.url));
const MAX_RUNS = 10;

type Stored = Pick<
  ExamBlueprint,
  "board" | "edition" | "name" | "runId" | "structure" | "topicFrequency" | "visibility"
>;

type Step = { stepId: string; stepName: string };
type PrepareInput = Parameters<typeof prepareBlueprintChecks>[0];
type AssembleInput = Parameters<typeof assembleBlueprint>[0];
type SaveInput = { reading: BlueprintReading };

function readArguments() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean" },
      out: { type: "string" },
      run: { type: "string" },
      runs: { default: "4", type: "string" },
    },
  });

  const [examBlueprintId] = positionals;

  if (values.help || !examBlueprintId || positionals.length > 1) {
    throw new Error(USAGE);
  }

  return {
    examBlueprintId,
    out: values.out,
    run: values.run,
    runs: wholeNumber(values.runs, MAX_RUNS, "runs"),
  };
}

function inspectWorkflow(args: string[]): unknown {
  const { status, stdout } = spawnSync(
    "pnpm",
    ["--filter", "api", "exec", "workflow", "inspect", ...args, "--backend", "vercel", "--json"],
    {
      cwd: API_FOLDER,
      encoding: "utf8",
      maxBuffer: 512 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    },
  );

  if (status !== 0) {
    throw new Error(
      `workflow inspect ${args[0]} failed (exit ${status}). Run \`vercel login\` and \`vercel link\` in apps/api.`,
    );
  }

  return JSON.parse(stdout);
}

function findWorkflowRun(stored: Stored): string {
  const { records } = runStaffCommand<{ records: { traceId: string | null }[] }>([
    "staff",
    "list",
    "AiCall",
    "--where",
    `runId eq ${stored.runId}`,
    "--fields",
    "traceId",
    "--limit",
    "1",
  ]);

  const traceId = records[0]?.traceId;

  if (!traceId?.startsWith("wrun_")) {
    throw new Error("No workflow run wrote the stored reading. Pass --run <wrun id>.");
  }

  return traceId;
}

/** Steps are listed newest first, so a reading read twice (once with corrections) gives its last. */
function readStepInput<Input>({ name, run, steps }: { name: string; run: string; steps: Step[] }) {
  const step = steps.find(({ stepName }) => stepName.endsWith(`//${name}`));

  if (!step) {
    throw new Error(`The run has no ${name}: it didn't read the notice to the end.`);
  }

  const payload = inspectWorkflow(["step", step.stepId, "--run", run, "--decrypt"]) as {
    input: { args: [Input] };
    output: unknown;
  };

  return { input: payload.input.args[0], output: payload.output };
}

function readProductionRun(run: string) {
  const steps = inspectWorkflow(["steps", "--run", run, "--all"]) as Step[];
  const read = <Input>(name: string) => readStepInput<Input>({ name, run, steps });

  const assembled = read<AssembleInput>("assembleBlueprintStep");

  return {
    assembled: { input: assembled.input, output: assembled.output as BlueprintReading },
    prepare: read<PrepareInput>("prepareBlueprintChecksStep").input,
    saved: read<SaveInput>("saveBlueprintStep").input.reading,
  };
}

/**
 * Only a shared exam's reading reaches the checker as shared content, and only one of the notice
 * production stores says what the next re-read would save, so anything else stops before spending.
 */
function requireReplayable({
  production,
  stored,
}: {
  production: ReturnType<typeof readProductionRun>;
  stored: Stored;
}) {
  if (stored.visibility !== "public" || !production.prepare.shared) {
    throw new Error("Only a shared exam's reading can be replayed.");
  }

  const { sourceHash } = production.assembled.output.content.edition;

  if (sourceHash !== readBlueprintContent(stored).edition.sourceHash) {
    throw new Error(
      "That run read another version of the notice than production stores. Pass --run <wrun id> of a reading of the stored notice.",
    );
  }
}

/**
 * Domain shares and part numbers are read after assembly from documents only production holds, so
 * a replay whose subjects came out as production's takes production's shares and numbers for them,
 * as production saved them.
 */
function withProductionShares({
  content,
  production,
}: {
  content: BlueprintContent;
  production: ReturnType<typeof readProductionRun>;
}): { content: BlueprintContent; shares: boolean } {
  const same =
    JSON.stringify(content.structure.subjects) ===
    JSON.stringify(production.assembled.output.content.structure.subjects);

  if (!same) {
    return { content, shares: false };
  }

  const { subjects } = production.saved.content.structure;
  return { content: { ...content, structure: { ...content.structure, subjects } }, shares: true };
}

function summarizeTasks(content: BlueprintContent) {
  return (content.structure.mock?.sections ?? []).map((section) => ({
    kind: section.kind,
    minutes: section.minutes,
    name: section.name,
    questions: section.questions,
    tasks: (section.tasks ?? []).map((task) => ({
      criteria: task.grading?.criteria.length ?? 0,
      criteriaWithLevels:
        task.grading?.criteria.filter((criterion) => criterion.awards !== undefined).length ?? 0,
      officialIdentifier: task.officialIdentifier ?? null,
      points: task.points ?? null,
    })),
  }));
}

function summarize(content: BlueprintContent) {
  const scoring = content.structure.mock?.scoring;

  return {
    facts: {
      dates: countFacts(content.edition.dates),
      formats: countFacts(content.structure.formats),
      mock: countFacts(content.structure.mock),
      rules: countFacts(content.structure.rules),
      subjects: countFacts(content.structure.subjects),
      total: countFacts({
        edition: { ...content.edition, check: null },
        structure: content.structure,
      }),
    },
    marking: (scoring?.marking ?? []).map(({ format, part, points, questions }) => ({
      format,
      part,
      points,
      questions,
    })),
    mock: summarizeTasks(content),
    problems: content.edition.check?.problems ?? [],
    scale: scoring?.scale ? { max: scoring.scale.max, name: scoring.scale.name } : null,
  };
}

async function replay({
  production,
  stored,
}: {
  production: ReturnType<typeof readProductionRun>;
  stored: Stored;
}) {
  const { documents, shared } = production.prepare;
  const { findings, provenance } = production.assembled.input;
  const analytics = { contentScope: "shared" as const };

  const { batches, extraction, facts } = prepareBlueprintChecks(production.prepare);

  const checks = await Promise.all(
    batches.map((batch) => checkSourceFacts({ analytics, facts: batch, serviceTier: undefined })),
  );

  const reading = assembleBlueprint({
    checks,
    documents,
    extraction,
    facts,
    findings,
    provenance,
    shared,
  });

  if (!reading) {
    throw new Error("The replayed reading has no notice to assemble.");
  }

  const costUsd = checks.reduce((sum, check) => sum + (check.provenance.costUsd ?? 0), 0);

  // Production sets such a reading aside instead of saving it.
  if (reading.wholeExamSubjects) {
    return { costUsd, setAside: reading.wholeExamSubjects } as const;
  }

  const { content, shares } = withProductionShares({ content: reading.content, production });

  const checked =
    shared && reading.problems
      ? {
          ...content,
          edition: {
            ...content.edition,
            check: { checkedAt: new Date().toISOString(), problems: reading.problems },
          },
        }
      : content;

  const saved = await previewBlueprintUpdate({
    input: { board: null, content: checked, notDownloaded: [] },
    stored: { board: stored.board, read: readBlueprintContent(stored) },
  });

  return {
    changed: saved.changes.map(({ field }) => field),
    content: saved.content,
    costUsd,
    setAside: null,
    shares,
    summary: summarize(saved.content),
  };
}

async function main() {
  const { examBlueprintId, out, run, runs } = readArguments();

  const { record: stored } = runStaffCommand<{ record: Stored | null }>([
    "staff",
    "get",
    "ExamBlueprint",
    examBlueprintId,
    "--fields",
    "name,board,runId,structure,edition,topicFrequency,visibility",
  ]);

  if (!stored) {
    throw new Error("No exam blueprint has that id.");
  }

  const workflowRun = run ?? findWorkflowRun(stored);
  const production = readProductionRun(workflowRun);
  requireReplayable({ production, stored });
  console.error(`Reading run ${workflowRun} of ${stored.name}; replaying it ${runs} times.`);
  const replays = [];

  for (let index = 0; index < runs; index += 1) {
    // oxlint-disable-next-line no-await-in-loop -- One replay at a time keeps the spend visible and stoppable.
    const result = await replay({ production, stored });

    const outcome = result.setAside
      ? "set aside"
      : `changed ${result.changed.join(", ") || "nothing"}`;

    console.error(`Replay ${index + 1}: $${result.costUsd.toFixed(4)}, ${outcome}`);

    replays.push(result);
  }

  if (out) {
    await writeFile(
      out,
      JSON.stringify(
        replays.map((result) => (result.setAside ? null : result.content)),
        null,
        2,
      ),
    );
  }

  console.log(
    JSON.stringify(
      {
        exam: stored.name,
        replays: replays.map((result) =>
          result.setAside
            ? { costUsd: result.costUsd, setAside: result.setAside }
            : {
                changed: result.changed,
                costUsd: result.costUsd,
                sharesFromProduction: result.shares,
                ...result.summary,
              },
        ),
        run: workflowRun,
        stored: summarize(readBlueprintContent(stored)),
      },
      null,
      2,
    ),
  );
}

await main();
