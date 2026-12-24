import { findMath } from "@zoonk/utils/math-spans";
import { z } from "zod";
import {
  choiceOptionSchema,
  choiceOptionsSchema,
  idSchema,
  labelSchema,
  optionTextSchema,
  promptSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { aimForItems, expressionSchema, unitSchema } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { evaluateOrNull, isClose, issue, onGrid } from "./_utils/template-helpers";

const MOVES_TARGET = 5;
const MAX_TICKS = 40;
const PARTS_TARGET = 4;
const SOLVER_STEPS_TARGET = 5;

const numberLineFields = z
  .object({
    label: labelSchema,
    max: z.number(),
    min: z.number(),
    moves: z
      .array(z.object({ by: z.number(), label: labelSchema.optional() }).strict())
      .min(1)
      .describe(aimForItems(MOVES_TARGET)),
    start: z.number(),
    step: z.number().positive(),
    unit: unitSchema.optional(),
  })
  .strict();

function numberLinePositions(fields: z.output<typeof numberLineFields>): number[] {
  const landings = fields.moves.map(
    (_, index) =>
      fields.start + fields.moves.slice(0, index + 1).reduce((sum, move) => sum + move.by, 0),
  );

  return [fields.start, ...landings];
}

export const numberLineTemplate = defineActivityTemplate({
  checks: ["numeric"],
  description:
    "Drag a dot along a number line; each move is drawn as a jump, so operations across zero make sense before the rule does. Fills: the range and step, the start value, the moves to make, where it should land, the check and the why.",
  fields: numberLineFields,
  id: "numberLine",
  needsData: false,
  presentation: {
    exercise:
      "The opening over the line with the dot at its start. Then one screen per move: its `label`, the sum the app writes (“−3 + 5 = ?”) and the dot to drag there.",
    result: "The jump drawn. Last, every jump with the explanation.",
  },
  value: (fields) => numberLinePositions(fields).at(-1) ?? null,
  verify: (fields) =>
    [
      fields.max <= fields.min &&
        issue("missingInteraction", "fields", "The number line has no range"),
      (fields.max - fields.min) / fields.step > MAX_TICKS &&
        issue("inconsistentFields", "fields.step", "The number line has too many ticks to read"),
      numberLinePositions(fields).some((position) => !onGrid(fields, position)) &&
        issue("inconsistentFields", "fields.moves", "Start and land on ticks of the number line"),
      fields.moves.some((move) => move.by === 0) &&
        issue("missingInteraction", "fields.moves", "A move of zero has nothing to show"),
    ].filter((item) => item !== false),
});

const sideSchema = z
  .object({
    label: labelSchema.optional(),
    parts: z.array(z.number().positive()).min(1).describe(aimForItems(PARTS_TARGET)),
    total: z.number().positive(),
  })
  .strict();

const areaModelFields = z.discriminatedUnion("model", [
  z
    .object({
      height: sideSchema,
      model: z.literal("area"),
      unit: unitSchema.optional(),
      width: sideSchema,
    })
    .strict(),
  z.object({ bar: sideSchema, model: z.literal("bar"), unit: unitSchema.optional() }).strict(),
]);

function areaModelSides(fields: z.output<typeof areaModelFields>) {
  return fields.model === "area" ? [fields.width, fields.height] : [fields.bar];
}

export const areaModelTemplate = defineActivityTemplate({
  checks: ["choice", "numeric"],
  description:
    "Split a rectangle (area model) or a bar (bar model) into easy parts to see why a product or a share works. The answer is the area (width total × height total) or the bar total. Fills: the model, sizes, where to split, units, the check question and the why.",
  fields: areaModelFields,
  id: "areaModel",
  needsData: false,
  presentation: {
    exercise:
      "The opening over the whole drawing. An area then asks for each of its last pieces, at most four: its two sides, with the size to type. Then the check's question. A bar goes straight to the question.",
    result: "The size in its place. Last, the whole tool to try.",
  },
  value: (fields) =>
    fields.model === "area" ? fields.width.total * fields.height.total : fields.bar.total,
  verify: (fields) => [
    ...areaModelSides(fields).flatMap((side, index) =>
      isClose(
        side.parts.reduce((sum, part) => sum + part, 0),
        side.total,
      )
        ? []
        : [
            issue(
              "inconsistentFields",
              `fields.sides.${index}`,
              "The parts don't add up to the total",
            ),
          ],
    ),
    ...(areaModelSides(fields).some((side) => side.parts.length > 1)
      ? []
      : [
          issue("missingInteraction", "fields", "Nothing is split, so there is nothing to explore"),
        ]),
  ],
});

/** Players read solver steps as rich text. Some calculations are bare LaTeX, others ordinary prices. */
function solverMath(text: string): string {
  if (!/\\[A-Za-z,%]|\{[,.]\}|\S[_^]\S/u.test(text) || findMath(text) || text.includes("`")) {
    return text;
  }

  const latex = text.replaceAll(/(?<!\\)[$%]/gu, String.raw`\$&`);
  return `$$ ${latex} $$`;
}

const solverStepSchema = z
  .object({
    choices: choiceOptionsSchema(choiceOptionSchema),
    expression: expressionSchema,
    id: idSchema,
    math: optionTextSchema.overwrite(solverMath),
    prompt: promptSchema,
    unit: unitSchema.optional(),
    value: z.number(),
  })
  .strict();

export const stepSolverTemplate = defineActivityTemplate({
  checks: ["interaction", "numeric"],
  description:
    "Choose the next operation, then see the math. Only for choosing operations. No measuring or number entry: the tool computes every result itself. Use interaction, never numeric, for practice. Do not supply completed calculations. Each step needs math, an expression, choices and feedback.",
  expected: (fields) => ({
    kind: "assignment",
    pairs: Object.fromEntries(
      fields.steps.map((step) => [
        step.id,
        step.choices.find((choice) => choice.isCorrect)?.id ?? "",
      ]),
    ),
  }),
  fields: z
    .object({
      problem: promptSchema,
      steps: uniqueIdsSchema(solverStepSchema, { min: 2 }).describe(
        aimForItems(SOLVER_STEPS_TARGET),
      ),
    })
    .strict(),
  formulas: (fields) =>
    fields.steps.map((step, index) => ({
      expression: step.expression,
      path: `fields.steps.${index}.expression`,
      ranges: [],
    })),
  id: "stepSolver",
  needsData: false,
  presentation: {
    exercise:
      "The opening. Then one screen per step: the problem, the math so far, the step's prompt and its choices as answers.",
    result: "The choice's reason, and the step's math. Last, all the math with the explanation.",
  },
  value: (fields, target) => {
    const step = target.output
      ? fields.steps.find((item) => item.id === target.output)
      : fields.steps.at(-1);

    return step ? evaluateOrNull(step.expression) : null;
  },
  verify: (fields) =>
    fields.steps.flatMap((step, index) => {
      const computed = evaluateOrNull(step.expression);

      return computed === null || isClose(step.value, computed)
        ? []
        : [
            issue(
              "answerMismatch",
              `fields.steps.${index}.value`,
              `Step value ${String(step.value)} doesn't match the computed ${String(computed)}`,
            ),
          ];
    }),
});
