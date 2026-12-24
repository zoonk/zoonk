import { aimForCharacters } from "@zoonk/utils/character-target";
import { normalizeProgramOutput } from "@zoonk/utils/program-output";
import { z } from "zod";
import {
  explanationSchema,
  idSchema,
  labelSchema,
  promptSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { aimForItems, codeSchema, identifierSchema } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { PROGRAM_LANGUAGES, PROGRAM_LANGUAGE_IDS } from "../programs/program-languages";
import {
  NOT_RUN,
  fillGap,
  gapIssues,
  gapLine,
  gapSteps,
  writtenGapSteps,
} from "./_utils/gap-steps";
import {
  INPUT_RULES,
  inputIssues,
  inputSchema,
  lineCount,
  solutionIssues,
} from "./_utils/program-fields";
import { issue } from "./_utils/template-helpers";

const EDITABLE_LINES_TARGET = 10;
const OUTPUT_TARGET = 500;
const MISTAKES_TARGET = 4;
const PAUSES_TARGET = 4;
const PAUSE_OPTIONS_TARGET = 4;
const TRACE_STEPS_TARGET = 40;
const WATCHED_TARGET = 4;
const TRACE_VALUE_TARGET = 60;

const runnerLanguageConventions = PROGRAM_LANGUAGE_IDS.map((id) => {
  const { name, convention }: { name: string; convention?: string } = PROGRAM_LANGUAGES[id];
  return convention ? `${name} (${convention.replace(/\.$/u, "")})` : name;
});

export const codeRunnerLanguageSchema = z.enum(PROGRAM_LANGUAGE_IDS);
export const codeTracerLanguageSchema = z.enum(["javascript", "python"]);

const outputSchema = aimForCharacters(z.string(), OUTPUT_TARGET);

const codeRunnerFields = z
  .object({
    editableLines: z
      .array(z.number().int().positive())
      .min(1)
      .describe(aimForItems(EDITABLE_LINES_TARGET)),
    example: z.strictObject({ code: codeSchema, shows: outputSchema.optional() }).optional(),
    expectedOutput: aimForCharacters(z.string().min(1), OUTPUT_TARGET),
    fileName: labelSchema.optional(),
    free: promptSchema.optional(),
    input: inputSchema,
    language: codeRunnerLanguageSchema,
    mistakes: z
      .array(
        z
          .object({
            feedback: explanationSchema,
            output: aimForCharacters(z.string(), OUTPUT_TARGET),
          })
          .strict(),
      )
      .describe(aimForItems(MISTAKES_TARGET)),
    solution: codeSchema,
    starterCode: codeSchema,
    steps: gapSteps(codeSchema, outputSchema).optional(),
  })
  .strict();

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the working example first, then what grows from it. */

/** A program that grows one piece at a time. What it prints comes from running it, never from the writer. */
const writtenProgram = z
  .strictObject({
    language: z.enum(PROGRAM_LANGUAGE_IDS),
    fileName: labelSchema.optional(),
    example: z
      .strictObject({ code: codeSchema })
      .describe(
        "A small program that already works and uses the lesson's idea once. The opening tells what it does and for whom.",
      ),
    steps: writtenGapSteps(codeSchema),
    input: inputSchema.describe(
      "What a person types while it runs, one item per line it reads, enough for the last step.",
    ),
    free: promptSchema.describe(
      "One sentence that hands the finished program over and suggests one small change, by what a person would see.",
    ),
  })
  .transform((written) => {
    const last = written.steps.at(-1);
    const code = last?.code ?? "";

    return {
      ...written,
      editableLines: [gapLine(code)],
      expectedOutput: NOT_RUN,
      mistakes: [],
      solution: fillGap(code, last?.answer ?? []),
      starterCode: fillGap(code, []),
    };
  });

/* oxlint-enable eslint/sort-keys */

export const codeRunnerTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description: `Edit a line in a working program and run it to change what it prints, even on first use. Supply the surrounding syntax. Name the editable line and expected output in the brief. Every requested change must affect that output, and the starter must give a different result. Use a single file, the standard library and no network. Runnable languages: ${runnerLanguageConventions.join(", ")}. ${INPUT_RULES} Other languages read \`input\` on standard input (Scanner, scanf, readLine and the like), and what they read doesn't appear in the output. The learner's program output must equal the expected output. \`solution\` is the starter code with only the editable lines fixed. The checker runs it before publishing, and \`expectedOutput\` must be exactly what it prints. Keep output the same on every run and every device: no randomness, clock, time zone or locale formatting. Fills: the language, starter code, editable lines, the input it reads if any, solution, expected output and, for the output each likely mistake prints, feedback that says what that output shows (another program can print the same output, so never what the code must contain).`,
  expected: (fields) => ({ kind: "output", output: normalizeProgramOutput(fields.expectedOutput) }),
  fields: codeRunnerFields,
  id: "codeRunner",
  needsData: false,
  presentation: {
    exercise:
      "Starter code with editable lines, input, expected output and actual output on Run. Mistake feedback can appear after a run.",
    result: "Submitted run and explanation. A solution reveal ends the attempt.",
  },
  verify: (fields) => [
    ...gapIssues(fields.steps),
    ...[
      fields.editableLines.some((line) => line > lineCount(fields.starterCode)) &&
        issue(
          "inconsistentFields",
          "fields.editableLines",
          "An editable line is past the end of the code",
        ),
      fields.mistakes.some(
        (mistake) =>
          normalizeProgramOutput(mistake.output) === normalizeProgramOutput(fields.expectedOutput),
      ) && issue("inconsistentFields", "fields.mistakes", "A mistake produces the expected output"),
    ].filter((item) => item !== false),
    ...solutionIssues(fields),
    ...inputIssues(fields.input),
  ],
  writtenFields: writtenProgram,
});

const traceValueSchema = z.union([
  aimForCharacters(z.string(), TRACE_VALUE_TARGET),
  z.number(),
  z.boolean(),
]);

const codeTracerFields = z
  .object({
    code: codeSchema,
    input: inputSchema,
    language: codeTracerLanguageSchema,
    pauses: z
      .array(
        z
          .object({
            options: uniqueIdsSchema(z.object({ id: idSchema, text: labelSchema }).strict(), {
              min: 2,
            }).describe(aimForItems(PAUSE_OPTIONS_TARGET)),
            question: promptSchema,
            step: z.number().int().nonnegative(),
            variable: identifierSchema,
          })
          .strict(),
      )
      .min(1)
      .describe(aimForItems(PAUSES_TARGET)),
    trace: z
      .array(
        z
          .object({
            line: z.number().int().positive(),
            values: z.array(z.object({ name: identifierSchema, value: traceValueSchema }).strict()),
          })
          .strict(),
      )
      .min(2)
      .describe(aimForItems(TRACE_STEPS_TARGET)),
    watch: z.array(identifierSchema).min(1).describe(aimForItems(WATCHED_TARGET)),
  })
  .strict();

type CodeTracerFields = z.output<typeof codeTracerFields>;
type Pause = CodeTracerFields["pauses"][number];

function tracedValue(fields: CodeTracerFields, pause: Pause): string | null {
  const value = fields.trace[pause.step]?.values.find(
    (item) => item.name === pause.variable,
  )?.value;

  return value === undefined ? null : String(value);
}

function matchingOptions(fields: CodeTracerFields, pause: Pause) {
  const value = tracedValue(fields, pause);
  return pause.options.filter((option) => option.text.trim() === value);
}

function tracerIssues(fields: CodeTracerFields) {
  return [
    ...inputIssues(fields.input),
    ...fields.trace
      .filter((step) => step.line > lineCount(fields.code))
      .map(() =>
        issue("inconsistentFields", "fields.trace", "A trace step points past the end of the code"),
      ),
    ...fields.pauses.flatMap((pause, index) => {
      const path = `fields.pauses.${index}`;

      if (!fields.watch.includes(pause.variable) || tracedValue(fields, pause) === null) {
        return [
          issue("inconsistentFields", path, "The pause asks about a value the trace doesn't show"),
        ];
      }

      return matchingOptions(fields, pause).length === 1
        ? []
        : [issue("answerMismatch", path, "Exactly one option must equal the traced value")];
    }),
  ];
}

export const codeTracerTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description: `Step through JavaScript or Python code line by line and predict what changes, like binary search narrowing a list. ${INPUT_RULES} The screen shows the input beside the code and marks a line read at each step whose line calls input() or prompt(), so call them on lines the trace lists, never inside a helper function, and list every step that reads a line. JavaScript runs with no web page, so no document, window or DOM. Each trace step is a line right after it runs, with the watched values it changed; a value not listed keeps its last one. Code runs the program before publishing and the trace must match that run: steps in the order the lines run (steps may be skipped), every shown value as it is at that moment, and a program that finishes. Write each value exactly as the language prints it. For text values, use the text itself without adding quote characters around it. Use a string when JSON would change what is shown, such as Python 20.0, -0.0, True or None. Use the printed spacing for collections, such as Python [1, 2] or JavaScript [ 1, 2 ]. At each pause copy the same printed value into exactly one option. Fills: the code, the input it reads if any, variables to watch, the trace, and pause points with their prediction questions.`,
  expected: (fields) => ({
    kind: "assignment",
    pairs: Object.fromEntries(
      fields.pauses.map((pause, index) => [
        String(index),
        matchingOptions(fields, pause)[0]?.id ?? "",
      ]),
    ),
  }),
  fields: codeTracerFields,
  id: "codeTracer",
  needsData: false,
  presentation: {
    exercise:
      "Code and input. Execution reveals trace values progressively, pausing for predictions before revealing those values.",
    result: "Prediction results and explanation.",
  },
  verify: (fields) => tracerIssues(fields),
});
