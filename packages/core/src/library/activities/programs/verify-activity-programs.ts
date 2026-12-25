import "server-only";
import { isDeepStrictEqual } from "node:util";
import { checkActivityAnswer } from "../activity-answers";
import { type ActivityStepContent } from "../activity-templates";
import { type ActivityIssue } from "../define-activity-template";
import { fillGap } from "../templates/_utils/gap-steps";
import { patternAccepts, testFormulaExamples } from "../templates/_utils/pattern-checks";
import { issue } from "../templates/_utils/template-helpers";
import { builtUpCheck, sameResultIssue } from "./built-up-check";
import { instrumentJavaScript } from "./instrument-javascript";
import { type ProgramCheck, runIssues } from "./program-check";
import { inputReadByStep } from "./program-input";
import { MAX_QUERY_ROWS } from "./program-limits";
import { type ProgramRun } from "./program-runs";
import { type ProgramJob, runPrograms } from "./run-programs";
import { sqlSetupStatements } from "./sql-setup";
import { findTraceMismatch, inputLines } from "./trace-match";

const PREVIEW_LENGTH = 300;
const PREVIEW_ROWS = 10;

type ContentOf<TTemplate extends ActivityStepContent["template"]> = Extract<
  ActivityStepContent,
  { template: TTemplate }
>;

function preview(text: string): string {
  return JSON.stringify(text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH)}…` : text);
}

/** What a person sees of a run: what it printed, then the error that stopped it. */
function printed(run: ProgramRun): string {
  return [run.output.trimEnd(), run.error?.message].filter(Boolean).join("\n");
}

function codeRunnerCheck(content: ContentOf<"codeRunner">): ProgramCheck {
  const { input = [], language, solution, starterCode, steps } = content.fields;

  if (steps) {
    return builtUpCheck({
      example: content.fields.example?.code,
      job: (code) => ({ code, input, kind: language }),
      kind: language,
      read: printed,
      steps,
      toContent: ({ example, last, steps: shown }) => ({
        ...content,
        fields: {
          ...content.fields,
          ...(content.fields.example && { example: { ...content.fields.example, shows: example } }),
          expectedOutput: last || content.fields.expectedOutput,
          steps: shown,
        },
      }),
    });
  }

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
  const { solution, steps, tables } = content.fields;

  if (steps) {
    return builtUpCheck({
      example: content.fields.example?.code,
      job: (query) => ({ kind: "sql", query, setup: sqlSetupStatements(tables) }),
      kind: "sql",
      read: (run) => run.table ?? undefined,
      steps,
      toContent: ({ example, last, steps: shown }) => ({
        ...content,
        fields: {
          ...content.fields,
          ...(content.fields.example && { example: { ...content.fields.example, shows: example } }),
          ...(last && { expected: { ...last, orderMatters: /\border\s+by\b/iu.test(solution) } }),
          steps: shown,
        },
      }),
    });
  }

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

type PatternFields = ContentOf<"patternTester">["fields"];

/** What a pattern does with every example: whether it lets it in, or the number it gives. */
function patternResults(fields: PatternFields, pattern: string) {
  if (fields.mode === "regex") {
    return patternAccepts(pattern, [...fields.shouldMatch, ...fields.shouldNotMatch]);
  }

  const { examples, tolerance } = fields;

  return testFormulaExamples(pattern, {
    examples: examples.map(({ inputs, output }) => ({
      inputs: Object.fromEntries(inputs.map(({ name, value }) => [name, value])),
      output,
    })),
    tolerance,
  }).map(({ value }) => value);
}

function patternIssues(fields: PatternFields): ActivityIssue[] {
  return (fields.steps ?? []).flatMap(({ answer, code, others }, index) => {
    const path = `fields.steps.${index}`;
    const right = patternResults(fields, fillGap(code, answer));

    return others.flatMap(({ text }, place) =>
      isDeepStrictEqual(patternResults(fields, fillGap(code, [text])), right)
        ? [sameResultIssue(text, `${path}.others.${place}`)]
        : [],
    );
  });
}

/** A pattern a model wrote runs here once, never on a read: a slow one would hold up the server. */
function withAcceptedSamples(content: ContentOf<"patternTester">): ActivityStepContent {
  const { fields } = content;

  if (fields.mode !== "regex" || !fields.steps) {
    return content;
  }

  const { example, shouldMatch, shouldNotMatch, steps } = fields;

  const accepted = (code: string) =>
    patternAccepts(code, [...shouldMatch, ...shouldNotMatch]) ?? undefined;

  return {
    ...content,
    fields: {
      ...fields,
      ...(example && { example: { ...example, shows: accepted(example.code) } }),
      steps: steps.map((step) => ({
        ...step,
        others: step.others.map((other) => ({
          ...other,
          shows: accepted(fillGap(step.code, [other.text])),
        })),
        shows: accepted(fillGap(step.code, step.answer)),
      })),
    },
  };
}

function programCheck(content: ActivityStepContent): ProgramCheck {
  if (content.template === "patternTester") {
    return {
      fill: () => withAcceptedSamples(content),
      jobs: [],
      judge: () => patternIssues(content.fields),
    };
  }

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

/** Each activity with what its programs showed, and what's wrong with them. */
export async function verifyActivityPrograms(
  contents: readonly ActivityStepContent[],
): Promise<{ content: ActivityStepContent; issues: ActivityIssue[] }[]> {
  const checks = contents.map((content) => programCheck(content));
  const runs = await runPrograms(checks.flatMap((check) => check.jobs));

  const starts = checks.map((_, index) =>
    checks.slice(0, index).reduce((total, check) => total + check.jobs.length, 0),
  );

  return contents.map((content, index) => {
    const check = checks[index];
    const own = runs.slice(starts[index], (starts[index] ?? 0) + (check?.jobs.length ?? 0));
    return { content: check?.fill?.(own) ?? content, issues: check?.judge(own) ?? [] };
  });
}
