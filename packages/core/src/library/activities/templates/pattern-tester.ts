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
import { type GapStep, fillGap, gapIssues, gapSteps, writtenGapSteps } from "./_utils/gap-steps";
import {
  MAX_PATTERN_LENGTH,
  formulaPassesExamples,
  patternAccepts,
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

const patternSchema = z.string().min(1).max(MAX_PATTERN_LENGTH);

/** Whether a pattern lets each sample in, the ones to match first. A formula's results are worked out where they're drawn. */
const acceptedSchema = z.array(z.boolean());

const builtUp = {
  example: z.strictObject({ code: patternSchema, shows: acceptedSchema.optional() }).optional(),
  free: promptSchema.optional(),
  steps: gapSteps(patternSchema, acceptedSchema).optional(),
};

const patternTesterFields = z.discriminatedUnion("mode", [
  z
    .object({
      ...builtUp,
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
      ...builtUp,
      hints: hintsSchema,
      mode: z.literal("formula"),
      solution: expressionSchema,
      task: promptSchema,
      tolerance: toleranceSchema,
    })
    .strict(),
]);

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the examples first, then the pattern that grows to fit them. */

const writtenBuiltUp = {
  example: z
    .strictObject({ code: patternSchema })
    .describe(
      "A short pattern that already works for part of this. The opening tells what it does.",
    ),
  steps: writtenGapSteps(patternSchema).describe(
    "Each step's code is the whole pattern at that point. The last one is the finished pattern.",
  ),
  free: promptSchema.describe(
    "One sentence that hands the finished pattern over and suggests one small change to try.",
  ),
};

function finished<TWritten extends { steps: GapStep[] }>(written: TWritten) {
  const last = written.steps.at(-1);
  return { ...written, hints: [], solution: fillGap(last?.code ?? "", last?.answer ?? []) };
}

/** A pattern that grows one piece at a time until it fits every example. */
const writtenPattern = z.discriminatedUnion("mode", [
  z
    .strictObject({
      mode: z.literal("regex"),
      task: promptSchema,
      shouldMatch: z.array(sampleSchema).min(1).describe(aimForItems(SAMPLE_COUNT_TARGET)),
      shouldNotMatch: z.array(sampleSchema).min(1).describe(aimForItems(SAMPLE_COUNT_TARGET)),
      ...writtenBuiltUp,
    })
    .transform((written) => finished(written)),
  z
    .strictObject({
      mode: z.literal("formula"),
      task: promptSchema,
      examples: z
        .array(z.object({ inputs: z.array(namedValueSchema).min(1), output: z.number() }).strict())
        .min(2)
        .describe(aimForItems(SAMPLE_COUNT_TARGET)),
      tolerance: toleranceSchema,
      ...writtenBuiltUp,
    })
    .transform((written) => finished(written)),
]);

/* oxlint-enable eslint/sort-keys */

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

/** Every pattern a learner can see at work: the example, each step's right one and its wrong ones. */
function everyPattern({ example, solution, steps = [] }: z.output<typeof patternTesterFields>) {
  return [
    { path: "fields.solution", pattern: solution },
    ...(example ? [{ path: "fields.example", pattern: example.code }] : []),
    ...steps.flatMap(({ answer, code, others }, index) =>
      [answer, ...others.map(({ text }) => [text])].map((pieces) => ({
        path: `fields.steps.${index}`,
        pattern: fillGap(code, pieces),
      })),
    ),
  ];
}

export const patternTesterTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    'A regular expression (mode "regex") or a formula (mode "formula": spreadsheet cells as variables like A1, or the lesson\'s letters like p for algebra) that grows one piece at a time until it fits every example. The learner picks the missing piece and sees which examples it now fits. Regexes use JavaScript syntax. Repeated groups that repeat or alternate inside are refused. A formula reads the way math is written by hand (5(p + 2), 5p, 5 × p) as well as with *.',
  expected: (fields) =>
    fields.mode === "regex"
      ? { kind: "regex", shouldMatch: fields.shouldMatch, shouldNotMatch: fields.shouldNotMatch }
      : { examples: formulaExamples(fields), kind: "formula", tolerance: fields.tolerance },
  fields: patternTesterFields,
  id: "patternTester",
  needsData: false,
  presentation: {
    exercise:
      "The opening over the example pattern and what it does with each example. Then one screen per step: its `tell`, the pattern with one gap over the examples as they stand, its `ask` and the pieces to press. Then the explanation and `free` over the whole tool.",
    result: "What the pattern does to every example with the piece in, and the piece's line.",
  },
  verify: (fields) => {
    const steps = gapIssues(fields.steps);

    if (steps.length > 0) {
      return steps;
    }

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

    const slow = everyPattern(fields).filter(
      ({ pattern }) => !patternAccepts(pattern, [...fields.shouldMatch, ...fields.shouldNotMatch]),
    );

    if (slow.length > 0) {
      return slow.map(({ path }) =>
        issue("inconsistentFields", path, "The pattern is invalid or too slow to run"),
      );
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
  writtenFields: writtenPattern,
});
