import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import {
  explanationSchema,
  optionTextSchema,
  promptSchema,
} from "../../steps/contract/content-schemas";
import { type ActivityFormulaExample } from "../activity-expected-answer";
import {
  aimForItems,
  expressionSchema,
  namedValueSchema,
  toleranceSchema,
} from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import {
  MAX_PATTERN_LENGTH,
  compileSafeRegex,
  formulaPassesExamples,
  regexPassesExamples,
} from "./_utils/pattern-checks";
import { issue } from "./_utils/template-helpers";

const SAMPLE_COUNT_TARGET = 6;
const SAMPLE_TARGET = 40;
const HINTS_TARGET = 4;

const sampleSchema = aimForCharacters(z.string(), SAMPLE_TARGET);

const hintsSchema = z
  .array(z.object({ hint: explanationSchema, mistake: optionTextSchema }).strict())
  .describe(aimForItems(HINTS_TARGET));

const patternTesterFields = z.discriminatedUnion("mode", [
  z
    .object({
      hints: hintsSchema,
      mode: z.literal("regex"),
      shouldMatch: z.array(sampleSchema).min(1).describe(aimForItems(SAMPLE_COUNT_TARGET)),
      shouldNotMatch: z.array(sampleSchema).min(1).describe(aimForItems(SAMPLE_COUNT_TARGET)),
      solution: z.string().min(1).max(MAX_PATTERN_LENGTH),
      task: promptSchema,
    })
    .strict(),
  z
    .object({
      examples: z
        .array(z.object({ inputs: z.array(namedValueSchema).min(1), output: z.number() }).strict())
        .min(2)
        .describe(aimForItems(SAMPLE_COUNT_TARGET)),
      hints: hintsSchema,
      mode: z.literal("formula"),
      solution: expressionSchema,
      task: promptSchema,
      tolerance: toleranceSchema,
    })
    .strict(),
]);

type FormulaFields = Extract<z.output<typeof patternTesterFields>, { mode: "formula" }>;

function formulaExamples(fields: FormulaFields): ActivityFormulaExample[] {
  return fields.examples.map((example) => ({
    inputs: Object.fromEntries(example.inputs.map((input) => [input.name, input.value])),
    output: example.output,
  }));
}

function inputNamesOf(example: FormulaFields["examples"][number]): string {
  return example.inputs.map((input) => input.name).join(",");
}

function sharesInputNames(fields: FormulaFields): boolean {
  return new Set(fields.examples.map((example) => inputNamesOf(example))).size === 1;
}

export const patternTesterTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    'Write a regular expression (mode "regex") or a formula (mode "formula": spreadsheet cells as variables like A1, or the lesson\'s letters like p for algebra) and see it checked live against examples, like US ZIP codes. Code runs the reference solution against every example before publishing. Regexes use JavaScript syntax; repeated groups that repeat or alternate inside are refused. A formula reads the way math is written by hand (5(p + 2), 5p, 5 × p) as well as with *, so the task needn\'t explain notation; write the solution the way the lesson writes it. Fills: the task, examples that should and should not match (or inputs with outputs), the solution and hints for likely mistakes.',
  expected: (fields) =>
    fields.mode === "regex"
      ? { kind: "regex", shouldMatch: fields.shouldMatch, shouldNotMatch: fields.shouldNotMatch }
      : { examples: formulaExamples(fields), kind: "formula", tolerance: fields.tolerance },
  fields: patternTesterFields,
  id: "patternTester",
  needsData: false,
  presentation: {
    exercise:
      "The task over an empty field, the symbols this answer takes and the examples. Test it shows what each example did, and says the first one that came out wrong.",
    result: "Solution and explanation.",
  },
  verify: (fields) => {
    if (fields.mode === "formula" && !sharesInputNames(fields)) {
      return [
        issue(
          "inconsistentFields",
          "fields.examples",
          "Every example must list the same inputs in the same order, since the table shows one column per input",
        ),
      ];
    }

    if (fields.mode === "formula") {
      return formulaPassesExamples(fields.solution, {
        examples: formulaExamples(fields),
        tolerance: fields.tolerance,
      })
        ? []
        : [
            issue(
              "answerMismatch",
              "fields.solution",
              "The solution doesn't give every example's output",
            ),
          ];
    }

    if (!compileSafeRegex(fields.solution)) {
      return [
        issue("inconsistentFields", "fields.solution", "The pattern is invalid or too slow to run"),
      ];
    }

    return regexPassesExamples(fields.solution, fields)
      ? []
      : [
          issue(
            "answerMismatch",
            "fields.solution",
            "The solution doesn't sort the examples correctly",
          ),
        ];
  },
});
