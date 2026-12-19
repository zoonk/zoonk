import { z } from "zod";
import { idSchema, labelSchema, uniqueIdsSchema } from "../../steps/contract/content-schemas";
import { aimForItems, identifierSchema, outputSchema, variableSchema } from "../activity-schemas";
import { type ActivityCheckTarget, defineActivityTemplate } from "../define-activity-template";
import { parseExpression } from "../expression/parse-expression";
import { computeOutput, formulaModelIssues, outputFormulas } from "./_utils/formula-model";
import { modelProof } from "./_utils/model-proof";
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

export type FormulaModelFields = z.output<typeof formulaModelFields>;

function eventsOff(fields: Pick<FormulaModelFields, "events">): Record<string, number> {
  return Object.fromEntries((fields.events ?? []).map((event) => [event.name, 0]));
}

function defaultOutputId(fields: FormulaModelFields): string | undefined {
  return fields.plot?.y ?? fields.outputs[0]?.id;
}

function eventIssues(fields: FormulaModelFields) {
  const events = fields.events ?? [];

  const duplicates = duplicateIssues(
    [...fields.variables.map((variable) => variable.name), ...events.map((event) => event.name)],
    "fields.events",
    "Name",
  );

  if (fields.shapes) {
    return duplicates;
  }

  const used = new Set(
    fields.outputs.flatMap((output) => {
      const parsed = parseExpression(output.formula);
      return parsed.ok ? parsed.expression.variables : [];
    }),
  );

  return [
    ...duplicates,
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
    solution: (fields, check, purpose) => {
      const target = new Map(check.inputs?.map(({ name, value }) => [name, value]));

      const inputs = [
        ...fields.variables.map(({ name, initial }) => ({
          name,
          value: target.get(name) ?? initial,
        })),
        ...(fields.events ?? []).map(({ name }) => ({ name, value: target.get(name) ?? 0 })),
      ];

      if (purpose !== "hints" || !fields.shapes) {
        return inputs;
      }

      const output = check.output
        ? fields.outputs.find((item) => item.id === check.output)
        : fields.outputs[0];

      const parsed = output && parseExpression(output.formula);

      return parsed?.ok
        ? inputs.filter(({ name }) => parsed.expression.variables.includes(name))
        : inputs;
    },
    submit: (fields, inputs, check) =>
      Object.keys(inputs).length === fields.variables.length + (fields.events?.length ?? 0)
        ? modelValue(fields, { inputs, output: check.output ?? null })
        : null,
  },
  description:
    "Operate a setup and watch it respond. With `shapes`, a stepped slider can move a part between positions or slide a measuring guide over an exact drawing. Optional on/off switches (`events`) can change which parts appear. Show the effect in the drawing and a live reading, even for a discrete state or count. A numeric practice grades the final reading from the controls, accepting every setting that produces it. The learner can also set their own measured or calculated value on a slider. No free drawing, recorded sequence or option picking as a substitute for operating the setup. For a relationship between numbers use a plot instead.",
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
  verifyCheck: modelProof,
  writtenFields: formulaModelFields.describe(
    "Use at least one meaningful slider, with a label, initial value, range and step. Events start at 0 and toggle to 1. For practice use a numeric check with one reachable solution in inputs and the graded output id in output. Every setting giving that reading passes. Start outside the tolerance. Ask for the observable outcome in the prompt. Put the meaning of each setting on the controls or drawing, never list solution settings in hints or tell the learner which control position to use. For observation or calculation, let the learner enter the result. Never compute it for them or give it away at a control's limit. If the task requires a test condition, make it necessary for the graded reading. Start the explanation with what the successful state shows and why. " +
      "For a setup use shapes alone, without plot, compareAt, image or data. Draw the actual parts and their response in 320 × 200 from top left, y down. Use short labels clear of lines, with space on the right. Coordinates, sizes and opacity (0 to 1) are expression strings even for constants. Use slider and event names directly, never output ids. Use when with one control name and its visible values for alternate states. Lines end at (x2, y2), with an optional arrow there. A spectral line takes its wavelength in nm. Rectangles start at the top left, ellipses at their center. Keep sizes positive and everything within bounds at every setting (up to 4096 combinations). Trace every path and its endpoints, including crossings and gaps. Keep labels out of its way. Check alignment, scale and direction at both extremes and each switch state. In alt identify the initial state explicitly. Describe what changes in each item. " +
      "For a plot, plot.x names a slider and plot.y an output (default first of each), and compareAt marks an optional x value.",
  ),
});
