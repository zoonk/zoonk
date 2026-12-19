import { z } from "zod";
import { idSchema, labelSchema, uniqueIdsSchema } from "../../steps/contract/content-schemas";
import { aimForItems, identifierSchema, outputSchema, variableSchema } from "../activity-schemas";
import { type ActivityCheckTarget, defineActivityTemplate } from "../define-activity-template";
import { parseExpression } from "../expression/parse-expression";
import { computeOutput, formulaModelIssues, outputFormulas } from "./_utils/formula-model";
import { duplicateIssues, issue } from "./_utils/template-helpers";
import { shapesSchema } from "./shapes";

const VARIABLES_TARGET = 4;
const OUTPUTS_TARGET = 4;
const EVENTS_TARGET = 4;

const eventSchema = z.object({ label: labelSchema, name: identifierSchema }).strict();

const formulaModelFields = z
  .object({
    compareAt: z.number().optional(),
    events: z.array(eventSchema).describe(aimForItems(EVENTS_TARGET)).optional(),
    outputs: uniqueIdsSchema(outputSchema, { min: 1 }).describe(aimForItems(OUTPUTS_TARGET)),
    plot: z.object({ x: identifierSchema, y: idSchema }).strict().optional(),
    shapes: shapesSchema.optional(),
    title: labelSchema.optional(),
    variables: z.array(variableSchema).min(1).describe(aimForItems(VARIABLES_TARGET)),
  })
  .strict();

type FormulaModelFields = z.output<typeof formulaModelFields>;

function eventsOff(fields: Pick<FormulaModelFields, "events">): Record<string, number> {
  return Object.fromEntries((fields.events ?? []).map((event) => [event.name, 0]));
}

function defaultOutputId(fields: FormulaModelFields): string | undefined {
  return fields.plot?.y ?? fields.outputs[0]?.id;
}

function eventIssues(fields: FormulaModelFields) {
  const events = fields.events ?? [];

  const used = new Set(
    fields.outputs.flatMap((output) => {
      const parsed = parseExpression(output.formula);
      return parsed.ok ? parsed.expression.variables : [];
    }),
  );

  return [
    ...duplicateIssues(
      [...fields.variables.map((variable) => variable.name), ...events.map((event) => event.name)],
      "fields.events",
      "Name",
    ),
    ...events
      .filter((event) => !used.has(event.name))
      .map((event) =>
        issue("missingInteraction", "fields.events", `Event "${event.name}" changes nothing`),
      ),
  ];
}

function plotIssues(fields: FormulaModelFields) {
  const { compareAt, plot } = fields;
  const x = fields.variables.find((variable) => variable.name === (plot?.x ?? ""));
  const axis = plot ? x : fields.variables[0];

  return [
    fields.shapes !== undefined &&
      (plot !== undefined || compareAt !== undefined) &&
      issue("inconsistentFields", "fields.shapes", "Choose a drawing or a plot"),
    plot !== undefined &&
      !x &&
      issue("inconsistentFields", "fields.plot.x", "The x axis must be a slider"),
    plot !== undefined &&
      !fields.outputs.some((output) => output.id === plot.y) &&
      issue("inconsistentFields", "fields.plot.y", "The y axis must be an output"),
    compareAt !== undefined &&
      axis !== undefined &&
      (compareAt < axis.min || compareAt > axis.max) &&
      issue("inconsistentFields", "fields.compareAt", "The comparison is outside the slider range"),
  ].filter((item) => item !== false);
}

function modelValue(fields: FormulaModelFields, target: ActivityCheckTarget) {
  return computeOutput({
    ...fields,
    defaultOutput: defaultOutputId(fields),
    fixed: eventsOff(fields),
    target,
  });
}
export const formulaModelTemplate = defineActivityTemplate({
  checks: ["choice", "numeric"],
  controls: {
    solution: (fields, check) => {
      const target = new Map(check.inputs?.map(({ name, value }) => [name, value]));

      return [
        ...fields.variables.map(({ name, initial }) => ({
          name,
          value: target.get(name) ?? initial,
        })),
        ...(fields.events ?? []).map(({ name }) => ({ name, value: target.get(name) ?? 0 })),
      ];
    },
    submit: (fields, inputs, check) =>
      Object.keys(inputs).length === fields.variables.length + (fields.events?.length ?? 0)
        ? modelValue(fields, { inputs, output: check.output ?? null })
        : null,
  },
  description:
    "Move sliders to reach a target output and observe how each input affects it. Choose a reachable setting away from the starting point. Use shapes instead of a plot for a drawing: leave out `plot` and `compareAt`. A line with `arrow: true` points toward (x2, y2). A spectral line takes its wavelength in nm. Draw in 320 × 200 with expressions for coordinates, sizes and opacity. Keep them defined, legible and inside the frame at every slider value. Use `when` for special cases. Describe the drawing in alt and what changes in each item's description. The controls must change the drawing and outputs within 4096 stepped combinations. A model of formulas to play with: sliders drive outputs computed from formulas, with one output drawn across one slider's range, like money growing at a rate, where a thrown ball lands, an extra mortgage payment or a coffee cart's profit. Optional what-if `events` are 0/1 names the formulas use, off at the start; a check turns one on with an input of 1. `plot` names the slider on the x axis and the output on the y axis (default: the first of each), and `compareAt` marks one x value to compare with. A numeric check reads `output` (default: the plotted output) with the sliders at `inputs`. Fills: the formulas, the sliders with ranges and units, the outputs, any what-ifs, a short `title` for a named model (\"Projectile\") and the check question.",
  fields: formulaModelFields,
  formulas: (fields) =>
    outputFormulas({
      ...fields,
      extraRanges: (fields.events ?? []).map((event) => ({
        max: 1,
        min: 0,
        name: event.name,
        step: 1,
      })),
    }),
  id: "formulaModel",
  needsData: (fields) => !fields.shapes,
  preview: true,
  value: modelValue,
  verify: (fields) => [
    ...formulaModelIssues(fields),
    ...eventIssues(fields),
    ...plotIssues(fields),
  ],
});
