import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { runWithModels } from "../_utils/run-with-models.ts";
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
    env: (scratch) => {
      const productionFile = join(scratch, "production.json");
      // Vitest keeps its own process, and every one it starts, off the live product.
      writeFileSync(productionFile, JSON.stringify(readProduction(input.examBlueprintId)));

      return {
        EXAM_REREAD_OUT: input.out ? resolve(input.out) : "",
        EXAM_REREAD_PRODUCTION: productionFile,
        EXAM_REREAD_RUNS: String(input.runs),
      };
    },
    folder: "scripts/exam-reread",
    forecastUsd: RUN_FORECAST_USD * input.runs,
  });
} else {
  process.stderr.write(USAGE);
  process.exitCode = USAGE_ERROR;
}
