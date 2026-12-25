import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { runWithModels } from "../_utils/run-with-models.ts";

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
  const isCount = Number.isSafeInteger(runs) && runs >= 1 && runs <= MAX_RUNS;

  return examBlueprintId && isCount && !values.help
    ? { examBlueprintId, out: values.out, runs }
    : null;
}

const input = readArguments();

if (input) {
  process.exitCode = await runWithModels({
    env: {
      EXAM_REREAD_ID: input.examBlueprintId,
      EXAM_REREAD_OUT: input.out ? resolve(input.out) : "",
      EXAM_REREAD_RUNS: String(input.runs),
    },
    folder: "scripts/exam-reread",
    forecastUsd: RUN_FORECAST_USD * input.runs,
    usually: " (most re-reads cost $1 to $2; long scanned PDFs about $7)",
  });
} else {
  process.stderr.write(USAGE);
  process.exitCode = USAGE_ERROR;
}
