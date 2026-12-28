import "server-only";
import { type ToolCase, type ToolLesson } from "@zoonk/ai/tasks/tool-lesson/tool-lesson-schema";
import { z } from "zod";
import { type ExploreActivityContent } from "../../activities/activity-templates";
import { type ProgramRun } from "../../activities/programs/program-runs";
import { type ProgramJob, runPrograms } from "../../activities/programs/run-programs";
import { sqlSetupStatements } from "../../activities/programs/sql-setup";
import {
  codeRunnerLanguageSchema,
  sqlPlaygroundTemplate,
} from "../../activities/templates/computing";
import { heardRhythmSchema, keyboardFretboardTemplate } from "../../activities/templates/music";
import { validateExploreActivity } from "../../activities/validate-activity";

/** Each does something by itself, so a lesson's examples are watched on it: a program runs, a chord sounds. */
const SHOWN_TOOLS = [
  "codeRunner",
  "keyboardFretboard",
  "notationPlayer",
  "rhythmTapper",
  "sqlPlayground",
] as const;

type ShownTool = (typeof SHOWN_TOOLS)[number];

export function isShownTool(id: string): id is ShownTool {
  return SHOWN_TOOLS.some((tool) => tool === id);
}

const programSchema = z.strictObject({
  code: z.string().min(1),
  /** It's meant to stop with an error, to show why something matters. */
  fails: z.boolean().default(false),
  input: z.array(z.string()).optional(),
  language: codeRunnerLanguageSchema,
});

const querySchema = z.strictObject({ query: z.string().min(1) });

const soundSchema = z.strictObject({
  instrument: keyboardFretboardTemplate.fields.shape.instruments.element,
  sound: keyboardFretboardTemplate.fields.shape.target,
});

export const tablesSchema = sqlPlaygroundTemplate.fields.shape.tables;

/** What a screen where the tool does its thing by itself holds of that tool. */
type ShownContent =
  | { explore: ExploreActivityContent }
  | { rhythm: z.output<typeof heardRhythmSchema> };

type Shown = { content: ShownContent; problems: [] } | { content: null; problems: string[] };

function refuse(...problems: string[]): Shown {
  return { content: null, problems };
}

function describeSchemaIssues({ issues }: z.ZodError): string[] {
  return issues.map(({ message, path }) => `${path.map(String).join(".")}: ${message}`);
}

/** What stopped a run, in words a repair can follow. Null for one that finished. */
function readStop({ error, status }: ProgramRun): string | null {
  if (status === "done") {
    return null;
  }

  const line = error?.line ? ` on line ${String(error.line)}` : "";
  return `it stops${line}: ${error?.message ?? status}`;
}

async function runOne(job: ProgramJob): Promise<ProgramRun> {
  const [run] = await runPrograms([job]);

  if (!run) {
    throw new Error("The program runner gave nothing back");
  }

  return run;
}

/** What a query gives on the lesson's tables, so nobody works its rows out by hand. */
export async function runLessonQuery(query: string, tables: z.output<typeof tablesSchema>) {
  const run = await runOne({ kind: "sql", query, setup: sqlSetupStatements(tables) });
  const stop = readStop(run);

  return stop === null && run.table
    ? { expected: { ...run.table, orderMatters: /\border\s+by\b/iu.test(query) }, problem: null }
    : { expected: null, problem: stop ?? "it gives no table" };
}

async function showProgram(shows: unknown): Promise<Shown> {
  const parsed = programSchema.safeParse(shows);

  if (!parsed.success) {
    return refuse(...describeSchemaIssues(parsed.error));
  }

  const { code, fails, input, language } = parsed.data;
  const run = await runOne({ code, input, kind: language });
  const stop = readStop(run);

  if ((stop !== null) !== fails) {
    return refuse(stop ?? "`fails` is true, and it doesn't stop with an error");
  }

  const printed = run.output.trimEnd() || run.error?.message;

  return printed
    ? {
        content: {
          explore: {
            fields: {
              editableLines: [1],
              expectedOutput: printed,
              ...(input && { input }),
              language,
              mistakes: [],
              solution: code,
              starterCode: code,
            },
            template: "codeRunner",
          },
        },
        problems: [],
      }
    : refuse("it prints nothing, so there's nothing to see");
}

async function showQuery(shows: unknown, given: ToolLesson["tables"]): Promise<Shown> {
  const query = querySchema.safeParse(shows);
  const tables = tablesSchema.safeParse(given);

  if (!query.success || !tables.success) {
    return refuse(
      ...(query.error ? describeSchemaIssues(query.error) : []),
      ...(tables.error ? ["the lesson's `tables` don't have their shape"] : []),
    );
  }

  const { expected, problem } = await runLessonQuery(query.data.query, tables.data);

  return expected
    ? {
        content: {
          explore: {
            data: { isExample: true },
            fields: { expected, mistakes: [], solution: query.data.query, tables: tables.data },
            template: "sqlPlayground",
          },
        },
        problems: [],
      }
    : refuse(problem);
}

function showSound(shows: unknown): Shown {
  const parsed = soundSchema.safeParse(shows);

  return parsed.success
    ? {
        content: {
          explore: {
            fields: { instruments: [parsed.data.instrument], target: parsed.data.sound },
            template: "keyboardFretboard",
          },
        },
        problems: [],
      }
    : refuse(...describeSchemaIssues(parsed.error));
}

function showRhythm(shows: unknown): Shown {
  const parsed = heardRhythmSchema.safeParse(shows);

  return parsed.success
    ? { content: { rhythm: parsed.data }, problems: [] }
    : refuse(...describeSchemaIssues(parsed.error));
}

function showTune(shows: unknown): Shown {
  const checked = validateExploreActivity({ fields: shows, template: "notationPlayer" });

  return checked.ok
    ? { content: { explore: checked.content }, problems: [] }
    : refuse(...checked.issues.map(({ message, path }) => `${path}: ${message}`));
}

/** What the tool does on its own in an example, as its screen holds it. */
export function toShownContent({
  shows,
  tables,
  tool,
}: Pick<ToolLesson, "tables"> & { shows: ToolCase["shows"]; tool: ShownTool }): Promise<Shown> {
  switch (tool) {
    case "codeRunner":
      return showProgram(shows);
    case "keyboardFretboard":
      return Promise.resolve(showSound(shows));
    case "notationPlayer":
      return Promise.resolve(showTune(shows));
    case "rhythmTapper":
      return Promise.resolve(showRhythm(shows));
    case "sqlPlayground":
      return showQuery(shows, tables);
    default:
      return tool satisfies never;
  }
}
