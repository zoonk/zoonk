import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  checkLocalBudget,
  formatUsd,
} from "../../../../packages/ai/src/local-spend/local-budget.ts";

const USAGE = `Usage: pnpm --filter api school:unit <unit.json> --out <folder> --forecast <usd>

Writes one unit of a school course as production would, with this checkout's code and real models,
on a database that's dropped at the end: its lessons, and a class with an activity, a quick check
and a worksheet for each official item. <unit.json> is the workflow's input (SchoolUnitInput).
Everything it writes, every model call and the pictures are kept in the folder, and so is every
answer: started again on the same folder, a run pays only for what's new.

  --by-hand <maker>  Calls to its models (anthropic) wait in <folder>/answers: write the answer to
                     <name>.prompt.md in <name>.answer.txt beside it.
  --from <folder>    Keeps that run's plan of the unit and its class, and writes only the lessons.
  --lesson <number>  Writes that lesson of the unit alone, counted from 1.

 Each run prints
what it spent, which is the next one's --forecast: it stops the run when the local budget can't
cover it.
`;

const USAGE_ERROR = 2;
const API_FOLDER = resolve(import.meta.dirname, "../..");

function readArguments() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      "by-hand": { type: "string" },
      forecast: { type: "string" },
      from: { type: "string" },
      help: { type: "boolean" },
      lesson: { type: "string" },
      out: { type: "string" },
    },
  });

  const [input] = positionals;
  const forecast = Number(values.forecast);

  return input && values.out && forecast > 0 && !values.help
    ? {
        byHand: values["by-hand"] ?? "",
        forecast,
        from: values.from ? resolve(values.from) : "",
        input: resolve(input),
        lesson: values.lesson ?? "",
        out: resolve(values.out),
      }
    : null;
}

async function writeUnit({
  byHand,
  forecast,
  from,
  input,
  lesson,
  out,
}: NonNullable<ReturnType<typeof readArguments>>) {
  const envFile = resolve(API_FOLDER, ".env");

  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }

  process.stdout.write(`Forecast: up to ${formatUsd(forecast)}.\n`);
  const overBudget = await checkLocalBudget({ needUsd: forecast });

  if (overBudget) {
    process.stderr.write(`${overBudget}\n`);
    return 1;
  }

  const { status } = spawnSync(
    "pnpm",
    ["exec", "vitest", "run", "--config", "vitest.reread.config.mts", "scripts/school-unit"],
    {
      cwd: API_FOLDER,
      env: {
        ...process.env,
        SCHOOL_UNIT_BY_HAND: byHand,
        SCHOOL_UNIT_FROM: from,
        SCHOOL_UNIT_INPUT: input,
        SCHOOL_UNIT_LESSON: lesson,
        SCHOOL_UNIT_OUT: out,
      },
      stdio: "inherit",
    },
  );

  return status ?? 1;
}

const values = readArguments();

if (values) {
  process.exitCode = await writeUnit(values);
} else {
  process.stderr.write(USAGE);
  process.exitCode = USAGE_ERROR;
}
