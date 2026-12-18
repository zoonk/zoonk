import { z } from "zod";
import { idSchema, labelSchema, uniqueIdsSchema } from "../../steps/contract/content-schemas";
import { aimForItems, identifierSchema, outputSchema, variableSchema } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { computeOutput, formulaModelIssues } from "./_utils/formula-model";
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

  return duplicateIssues(
    [...fields.variables.map((variable) => variable.name), ...events.map((event) => event.name)],
    "fields.events",
    "Name",
  );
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

/** Fewer stops than this is a pick between moves, which a decision's options ask far better. */
const MIN_SLIDER_STOPS = 3;

/**
 * A slider with two stops ("buy now (1) or later (0)") draws half a chair between them and hides
 * the choice: a pick between moves is a decision's options, or a `simulation` across turns.
 */
function choiceSliderIssues(fields: FormulaModelFields) {
  return fields.variables.flatMap((variable, index) =>
    Math.floor((variable.max - variable.min) / variable.step) + 1 < MIN_SLIDER_STOPS
      ? [
          issue(
            "inconsistentFields",
            `fields.variables.${index}`,
            `"${variable.label}" has only two values, so it's a choice, not a quantity: offer the moves as a decision's options (or a simulation when the choice plays out over turns), or use a what-if event`,
          ),
        ]
      : [],
  );
}

export const formulaModelTemplate = defineActivityTemplate({
  checks: ["choice", "numeric"],
  description:
    "Use shapes instead of a plot for a cut, spectrum or poster: with `shapes`, leave out `plot` and `compareAt`. A poster's lines are `text` items whose sizes are the sliders; a spectrum is one strip per sample, each line a vertical `line` with its `wavelength` in nm so it draws in its own color. A vector, force or flow is a `line` with `arrow: true`, its head at (x2, y2). A slider is a quantity with at least three stops, never a pick between two moves (buy now or later: that's a decision's options). Draw in 320 × 200 with expressions for all coordinates, sizes and opacity, defined and inside the frame at every slider value, each slider's minimum (often 0) included. Use when to replace singular cases with explicit geometry before evaluation. Describe the drawing in alt and the changing parts in each visible item’s description. Measure the change in outputs. The initial prediction and check inputs must give different results within 4096 stepped combinations. A model of formulas to play with: sliders drive outputs computed from formulas, with one output drawn across one slider's range, like money growing at a rate, where a thrown ball lands, an extra mortgage payment or a coffee cart's profit. Optional what-if `events` are 0/1 names the formulas use, off at the start; a check turns one on with an input of 1. `plot` names the slider on the x axis and the output on the y axis (default: the first of each), and `compareAt` marks one x value to compare with. A numeric check reads `output` (default: the plotted output) with the sliders at `inputs`. Fills: the formulas, the sliders with ranges and units, the outputs, any what-ifs, a short `title` for a named model (\"Projectile\") and the check question.",
  family: "model",
  fields: formulaModelFields,
  id: "formulaModel",
  needsData: (fields) => !fields.shapes,
  value: (fields, target) =>
    computeOutput({
      ...fields,
      defaultOutput: defaultOutputId(fields),
      fixed: eventsOff(fields),
      target,
    }),
  verify: (fields) => [
    ...formulaModelIssues(fields),
    ...choiceSliderIssues(fields),
    ...eventIssues(fields),
    ...plotIssues(fields),
  ],
});
