import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { runWithModels } from "../_utils/run-with-models.ts";

const USAGE = `Usage: pnpm --filter api school:unit <unit.json> --out <folder> --forecast <usd>

Writes one unit of a school course as production would, with this checkout's code and real models,
on a database that's dropped at the end: its lessons, and a class with an activity, a quick check
and a worksheet for each official item. <unit.json> is the workflow's input (SchoolUnitInput).
Everything it writes, every model call and the pictures are kept in the folder, and so is every
answer: started again on the same folder, a run pays only for what's new.

  --by-hand <maker>  Calls to its models (anthropic) wait in <folder>/answers: write the answer to
                     <name>.prompt.md in <name>.answer.txt beside it.
  --from <folder>    Keeps that run's plan of the unit and its class, and writes only the lessons.
  --icons <file>     The picture library, as "pnpm zoonk staff list LessonIcon" prints its records, in
                     one list. Without it, a drawn lesson pays to draw every picture it names.
  --lesson <number>  Writes that lesson of the unit alone, counted from 1.

 Each run prints
what it spent, which is the next one's --forecast: it stops the run when the local budget can't
cover it.
`;

const USAGE_ERROR = 2;

function readArguments() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      "by-hand": { type: "string" },
      forecast: { type: "string" },
      from: { type: "string" },
      help: { type: "boolean" },
      icons: { type: "string" },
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
        icons: values.icons ? resolve(values.icons) : "",
        input: resolve(input),
        lesson: values.lesson ?? "",
        out: resolve(values.out),
      }
    : null;
}

const values = readArguments();

if (values) {
  process.exitCode = await runWithModels({
    env: () => ({
      MODEL_CALLS_FILE: join(values.out, "calls.jsonl"),
      SCHOOL_UNIT_BY_HAND: values.byHand,
      SCHOOL_UNIT_FROM: values.from,
      SCHOOL_UNIT_ICONS: values.icons,
      SCHOOL_UNIT_INPUT: values.input,
      SCHOOL_UNIT_LESSON: values.lesson,
      SCHOOL_UNIT_OUT: values.out,
    }),
    folder: "scripts/school-unit",
    forecastUsd: values.forecast,
  });
} else {
  process.stderr.write(USAGE);
  process.exitCode = USAGE_ERROR;
}
