import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  checkLocalBudget,
  formatUsd,
} from "../../../../packages/ai/src/local-spend/local-budget.ts";

const USAGE = `Usage: pnpm --filter api exam:reread <examBlueprintId> [--runs <n>] [--out <file>]

Reads a shared exam's notice again as production's "Read notice again" does, with this checkout's
code and real models, on a copy of what production stores (read with your staff login), the exam's shared skill graphs
included, and lists every stored fact each re-read would change, the levels and conventions it adds,
the graph areas whose skills it changes and the asked subjects the graph still doesn't teach. A
re-read costs about as much as one in production: around $1 to $2, and about $7 for one with long
scanned PDFs.
`;

const MAX_RUNS = 5;

/** A re-read with long scanned PDFs, the usage's costliest, since the launcher can't tell which. */
const RUN_FORECAST_USD = 7;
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
  const isValid = Boolean(examBlueprintId) && Number.isSafeInteger(runs) && runs >= 1;

  return isValid && runs <= MAX_RUNS && !values.help
    ? { examBlueprintId, out: values.out, runs }
    : null;
}

async function readAgain({
  examBlueprintId,
  out,
  runs,
}: NonNullable<ReturnType<typeof readArguments>>) {
  const envFile = resolve(API_FOLDER, ".env");

  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }

  // A re-read the budget stops halfway has paid for nothing it can show, so it checks first.
  const forecast = RUN_FORECAST_USD * runs;

  process.stdout.write(
    `Forecast: up to ${formatUsd(forecast)} (most re-reads cost $1 to $2; long scanned PDFs about $7).\n`,
  );

  const overBudget = await checkLocalBudget({ needUsd: forecast });

  if (overBudget) {
    process.stderr.write(`${overBudget}\n`);
    return 1;
  }

  const { status } = spawnSync(
    "pnpm",
    ["exec", "vitest", "run", "--config", "vitest.reread.config.mts", "scripts/exam-reread"],
    {
      cwd: API_FOLDER,
      env: {
        ...process.env,
        EXAM_REREAD_ID: examBlueprintId,
        EXAM_REREAD_OUT: out ? resolve(out) : "",
        EXAM_REREAD_RUNS: String(runs),
      },
      stdio: "inherit",
    },
  );

  return status ?? 1;
}

const input = readArguments();

if (input) {
  process.exitCode = await readAgain(input);
} else {
  process.stderr.write(USAGE);
  process.exitCode = USAGE_ERROR;
}
