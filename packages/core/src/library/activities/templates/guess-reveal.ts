import { z } from "zod";
import { explanationSchema, labelSchema } from "../../steps/contract/content-schemas";
import { aimForItems, expressionSchema, unitSchema } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { evaluateOrNull, guessScaleIssues, isClose, issue } from "./_utils/template-helpers";

const WORKINGS_TARGET = 5;

const truthSchema = z.discriminatedUnion("kind", [
  z
    .object({
      expression: expressionSchema,
      kind: z.literal("computed"),
      workings: z
        .array(z.object({ expression: expressionSchema, label: labelSchema }).strict())
        .min(1)
        .describe(aimForItems(WORKINGS_TARGET)),
    })
    .strict(),
  z.object({ kind: z.literal("cited"), value: z.number() }).strict(),
]);

const guessRevealFields = z
  .object({
    comparison: explanationSchema.optional(),
    max: z.number(),
    min: z.number(),
    scale: z.enum(["linear", "log"]),
    takeaway: explanationSchema,
    truth: truthSchema,
    unit: unitSchema,
  })
  .strict();

type GuessRevealFields = z.output<typeof guessRevealFields>;

function trueValue(fields: GuessRevealFields): number | null {
  return fields.truth.kind === "cited"
    ? fields.truth.value
    : evaluateOrNull(fields.truth.expression);
}

function workingIssues(fields: GuessRevealFields, value: number | null) {
  if (fields.truth.kind !== "computed") {
    return [];
  }

  const lastWorking = evaluateOrNull(fields.truth.workings.at(-1)?.expression ?? "");

  return value !== null && lastWorking !== null && !isClose(lastWorking, value)
    ? [
        issue(
          "answerMismatch",
          "fields.truth.workings",
          "The last working doesn't reach the answer",
        ),
      ]
    : [];
}

export const guessRevealTemplate = defineActivityTemplate({
  checks: ["numeric"],
  description:
    'Guess on a scale first (linear or log), then see the real value next to the guess, so the gap is memorable, like how many seconds are in a year or how much the usual world map shrinks Africa. The real value is computed by code (`truth.kind` "computed": an expression and the workings that reach it) or a published figure (`truth.kind` "cited": its value is drawn from one cell of a `DATA` table named in `data`). Fills: the question, the scale and its range, the real value, an optional concrete comparison and the takeaway.',
  drawsData: {
    count: (fields) => (fields.truth.kind === "cited" ? 1 : 0),
    fill: (fields, { cells: [cell], unit }) =>
      cell && cell.value !== null
        ? {
            ...fields,
            truth: { kind: "cited" as const, value: cell.value },
            unit: unit ?? fields.unit,
          }
        : fields,
  },
  fields: guessRevealFields,
  formulas: (fields) =>
    fields.truth.kind === "computed"
      ? [
          { expression: fields.truth.expression, path: "fields.truth.expression", ranges: [] },
          ...fields.truth.workings.map((working, index) => ({
            expression: working.expression,
            path: `fields.truth.workings.${index}.expression`,
            ranges: [],
          })),
        ]
      : [],
  id: "guessReveal",
  /** Log-scale slider positions can be about 11% apart, so a tighter tolerance may reject every reachable value. */
  minTolerance: { kind: "relative", value: 0.1 },
  needsData: (fields) => fields.truth.kind === "cited",
  presentation: {
    exercise:
      "The opening. Then the check's question with three amounts as answers: the real one and two the app works out from it, far below and far above.",
    result: "The comparison, then the workings with the takeaway.",
  },
  value: (fields) => trueValue(fields),
  verify: (fields) => {
    const value = trueValue(fields);

    return [
      ...guessScaleIssues({ ...fields, trueValue: value, trueValuePath: "fields.truth" }),
      ...workingIssues(fields, value),
    ];
  },
});
