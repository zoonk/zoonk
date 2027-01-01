import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  describeLocalSpend,
  localBranch,
  refuseLocalSpend,
} from "../../../../packages/ai/src/local-spend/local-budget.ts";
import { runForegroundCommand } from "../../../../scripts/dev/process.mts";
import { readProduction } from "./read-production.ts";

const USAGE = `Usage: pnpm --filter api exam:reread <examBlueprintId> [--runs <n>] [--out <file>]

Reads a shared exam's notice again as production's "Read notice again" does, with this checkout's
code and real models, on a copy of what production stores (read with your staff login), the exam's shared skill graphs
included, and lists every stored fact each re-read would change, the levels and conventions it adds,
the graph areas whose skills it changes and the asked subjects the graph still doesn't teach. A
re-read costs about as much as one in production: around $1 to $2, and about $7 for one with long
scanned PDFs, which a branch's own amount of paid AI doesn't cover.
`;

const MAX_RUNS = 5;

/** What most re-reads cost at most: the launcher can't tell which exam has long scanned PDFs. */
const RUN_FORECAST_USD = 2;
const USAGE_ERROR = 2;
const API_FOLDER = resolve(import.meta.dirname, "../..");

function readArguments() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean" },
      out: { type: "string" },
      runs: { default: "1", type: "string" },
    },
  });

  const [examBlueprintId] = positionals;
  const runs = Number(values.runs);
  const isValid = Number.isSafeInteger(runs) && runs >= 1 && runs <= MAX_RUNS;

  return examBlueprintId && isValid && !values.help
    ? { examBlueprintId, out: values.out, runs }
    : null;
}

async function readAgain({
  examBlueprintId,
  out,
  runs,
}: NonNullable<ReturnType<typeof readArguments>>) {
  // A re-read stopped halfway has paid for nothing it can show, so it checks first.
  const branch = localBranch();
  const refusal = refuseLocalSpend({ branch, needUsd: RUN_FORECAST_USD * runs });

  if (refusal) {
    process.stderr.write(`${refusal}\n`);
    return 1;
  }

  process.stdout.write(`${describeLocalSpend({ branch })}\n`);

  const folder = mkdtempSync(join(tmpdir(), "exam-reread-"));
  const productionFile = join(folder, "production.json");

  try {
    // Vitest keeps its own process, and every one it starts, off the live product.
    writeFileSync(productionFile, JSON.stringify(readProduction(examBlueprintId)));

    const { code } = await runForegroundCommand({
      args: [
        "exec",
        "vitest",
        "run",
        "--config",
        "vitest.reread.config.mts",
        "scripts/exam-reread",
      ],
      command: "pnpm",
      currentDirectory: API_FOLDER,
      environment: {
        ...process.env,
        EXAM_REREAD_OUT: out ? resolve(out) : "",
        EXAM_REREAD_PRODUCTION: productionFile,
        EXAM_REREAD_RUNS: String(runs),
      },
    });

    return code ?? 1;
  } finally {
    rmSync(folder, { force: true, recursive: true });
  }
}

const input = readArguments();

if (input) {
  process.exitCode = await readAgain(input);
} else {
  process.stderr.write(USAGE);
  process.exitCode = USAGE_ERROR;
}
