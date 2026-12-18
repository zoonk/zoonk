import "server-only";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { checkActivityAnswer } from "../activity-answers";
import { type ActivityStepContent } from "../activity-templates";
import { type ActivityIssue } from "../define-activity-template";
import { issue } from "../templates/_utils/template-helpers";
import { instrumentJavaScript } from "./instrument-javascript";
import { inputReadByStep } from "./program-input";
import { type SandboxLanguage } from "./program-languages";
import {
  MAX_QUERY_ROWS,
  MAX_TRACE_STEPS,
  PROGRAM_TIME_LIMIT_MS,
  type ProgramKind,
} from "./program-limits";
import { type ProgramRun } from "./program-runs";
import { type ProgramJob, runPrograms } from "./run-programs";
import { compileSeconds, runSeconds } from "./sandbox-languages";
import { sqlSetupStatements } from "./sql-setup";
import { findTraceMismatch, inputLines } from "./trace-match";

const PREVIEW_LENGTH = 300;
const PREVIEW_ROWS = 10;

type ProgramCheck = { jobs: ProgramJob[]; judge: (runs: readonly ProgramRun[]) => ActivityIssue[] };

type ContentOf<TTemplate extends ActivityStepContent["template"]> = Extract<
  ActivityStepContent,
  { template: TTemplate }
>;

function preview(text: string): string {
  return JSON.stringify(text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH)}…` : text);
}

function failure(run: ProgramRun, kind: ProgramKind | SandboxLanguage | "html"): string | null {
  switch (run.status) {
    case "crashed":
      return "stopped the checker, likely by using too much memory";
    case "error": {
      const line = run.error?.line ? ` on line ${run.error.line}` : "";
      return `fails${line}: ${run.error?.message ?? "unknown error"}`;
    }
    case "timeout": {
      if (kind === "javascript" || kind === "python" || kind === "sql") {
        return `doesn't finish within ${PROGRAM_TIME_LIMIT_MS[kind] / MS_PER_SECOND} seconds`;
      }

      if (kind === "html") {
        return "could not parse the fragment";
      }

      const compileLimit = compileSeconds(kind);
      const runLimit = runSeconds(kind);

      return compileLimit
        ? `exceeds the time limit (${compileLimit} seconds to compile, ${runLimit} seconds to run)`
        : `doesn't finish within ${runLimit} seconds`;
    }
    case "tooManySteps":
      return `runs more than ${MAX_TRACE_STEPS} lines; trace a shorter program`;
    case "tooMuchOutput":
      return "prints far more than a lesson shows";
    case "done":
      return null;
    default:
      return null;
  }
}

function runIssues({
  kind,
  path,
  run,
  what,
}: {
  kind: ProgramKind | SandboxLanguage | "html";
  path: string;
  run: ProgramRun | undefined;
  what: string;
}): ActivityIssue[] {
  const problem = run ? failure(run, kind) : null;
  return problem ? [issue("programFails", path, `${what} ${problem}`)] : [];
}

function codeRunnerCheck(content: ContentOf<"codeRunner">): ProgramCheck {
  const { input = [], language, solution, starterCode } = content.fields;

  const printsExpected = (run: ProgramRun | undefined) =>
    run?.status === "done" && checkActivityAnswer(content, { kind: "output", output: run.output });

  return {
    jobs: [
      { code: solution, input, kind: language },
      { code: starterCode, input, kind: language },
    ],
    judge: ([solutionRun, starterRun]) => [
      ...runIssues({
        kind: language,
        path: "fields.solution",
        run: solutionRun,
        what: "The solution",
      }),
      ...(solutionRun?.status === "done" && !printsExpected(solutionRun)
        ? [
            issue(
              "answerMismatch",
              "fields.expectedOutput",
              `The solution prints ${preview(solutionRun.output)}; the expected output must be exactly what it prints`,
            ),
          ]
        : []),
      ...(printsExpected(starterRun)
        ? [
            issue(
              "missingInteraction",
              "fields.starterCode",
              "The starter code already prints the expected output; leave the learner something to fix",
            ),
          ]
        : []),
    ],
  };
}

function codeTracerCheck(content: ContentOf<"codeTracer">): ProgramCheck {
  const { code, input = [], language, trace, watch } = content.fields;
  const instrumented = language === "javascript" ? instrumentJavaScript({ code, watch }) : null;

  if (instrumented && !instrumented.ok) {
    const { line, message } = instrumented.error;
    const at = line ? ` on line ${line}` : "";

    return {
      jobs: [],
      judge: () => [issue("programFails", "fields.code", `The code fails${at}: ${message}`)],
    };
  }

  const job: ProgramJob = instrumented
    ? { code: instrumented.code, input, kind: "javascript" }
    : { code, input, kind: "python", watch };

  const reads = inputReadByStep({ code, input, language, trace });

  return {
    jobs: [job],
    judge: ([run]) => {
      const mismatch = run ? findTraceMismatch({ events: run.steps, reads, trace, watch }) : null;

      const shownRead = reads.at(-1) ?? 0;
      const unshownRead = !mismatch && run?.status === "done" && (run.read ?? 0) > shownRead;

      return [
        ...runIssues({ kind: language, path: "fields.code", run, what: "The code" }),
        ...(mismatch
          ? [issue("answerMismatch", `fields.trace.${mismatch.index}`, mismatch.message)]
          : []),
        ...(unshownRead
          ? [
              issue(
                "answerMismatch",
                "fields.trace",
                `The program reads ${inputLines(run?.read ?? 0)}, but the trace's steps read ${inputLines(shownRead)}: list every step that reads a line, so the screen marks each one read`,
              ),
            ]
          : []),
      ];
    },
  };
}

function describeTable(table: NonNullable<ProgramRun["table"]>): string {
  const count =
    table.rows.length > MAX_QUERY_ROWS ? `more than ${MAX_QUERY_ROWS}` : String(table.rows.length);

  const more = table.rows.length > PREVIEW_ROWS ? ` (${count} rows in all)` : "";
  return `columns ${JSON.stringify(table.columns)} and rows ${JSON.stringify(table.rows.slice(0, PREVIEW_ROWS))}${more}`;
}

function sqlPlaygroundCheck(content: ContentOf<"sqlPlayground">): ProgramCheck {
  const { solution, tables } = content.fields;

  return {
    jobs: [{ kind: "sql", query: solution, setup: sqlSetupStatements(tables) }],
    judge: ([run]) => {
      const table = run?.status === "done" ? run.table : null;

      const matches =
        table === null ||
        checkActivityAnswer(content, { columns: table.columns, kind: "rows", rows: table.rows });

      return [
        ...runIssues({ kind: "sql", path: "fields.solution", run, what: "The solution query" }),
        ...(table && !matches
          ? [
              issue(
                "answerMismatch",
                "fields.expected",
                `The solution returns ${describeTable(table)}; the expected result must match it exactly`,
              ),
            ]
          : []),
      ];
    },
  };
}

function programCheck(content: ActivityStepContent): ProgramCheck {
  if (content.template === "codeRunner") {
    return codeRunnerCheck(content);
  }

  if (content.template === "codeTracer") {
    return codeTracerCheck(content);
  }

  return content.template === "sqlPlayground"
    ? sqlPlaygroundCheck(content)
    : { jobs: [], judge: () => [] };
}

export async function verifyActivityPrograms(
  contents: readonly ActivityStepContent[],
): Promise<ActivityIssue[][]> {
  const checks = contents.map((content) => programCheck(content));
  const runs = await runPrograms(checks.flatMap((check) => check.jobs));

  const starts = checks.map((_, index) =>
    checks.slice(0, index).reduce((total, check) => total + check.jobs.length, 0),
  );

  return checks.map((check, index) =>
    check.judge(runs.slice(starts[index], (starts[index] ?? 0) + check.jobs.length)),
  );
}
