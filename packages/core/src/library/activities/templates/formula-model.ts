import { formatMathAnswer } from "@zoonk/utils/math-answer";
import { z } from "zod";
import { idSchema, labelSchema, uniqueIdsSchema } from "../../steps/contract/content-schemas";
import {
  aimForItems,
  expressionSchema,
  identifierSchema,
  outputSchema,
  variableSchema,
} from "../activity-schemas";
import { type ActivityCheckTarget, defineActivityTemplate } from "../define-activity-template";
import { parseExpression } from "../expression/parse-expression";
import { computeOutput, formulaModelIssues, outputFormulas } from "./_utils/formula-model";
import { modelProof } from "./_utils/model-proof";
import { duplicateIssues, issue } from "./_utils/template-helpers";
import { repottingSchema } from "./repotting";
import { shapesSchema, writtenShapes } from "./shapes";

const VARIABLES_TARGET = 4;
const OUTPUTS_TARGET = 4;
const EVENTS_TARGET = 4;

const eventSchema = z.object({ label: labelSchema, name: identifierSchema }).strict();

const namedPositions = z
  .array(z.strictObject({ label: labelSchema.trim().min(1), value: z.number() }))
  .min(2);

const modelVariable = variableSchema.extend({
  choices: namedPositions.optional(),
  control: z.enum(["stepper", "answer"]).optional(),
});

const modelOutput = outputSchema.extend({ states: namedPositions.optional() });

const formulaModelFields = z
  .object({
    compareAt: z.number().optional(),
    events: z.array(eventSchema).describe(aimForItems(EVENTS_TARGET)).optional(),
    outputs: uniqueIdsSchema(modelOutput, { min: 1 }).describe(aimForItems(OUTPUTS_TARGET)),
    plot: z.object({ x: identifierSchema, y: idSchema }).strict().optional(),
    setup: z
      .strictObject({ repotting: repottingSchema.optional(), y: expressionSchema.optional() })
      .optional(),
    shapes: shapesSchema.optional(),
    title: labelSchema.optional(),
    variables: z.array(modelVariable).min(1).describe(aimForItems(VARIABLES_TARGET)),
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
    formatReading: (fields, { answer, check, value, language }) => {
      const entry = fields.variables.find(({ control }) => control === "answer");

      if (entry && answer.kind === "inputs") {
        const typed = answer.inputs.find(({ name }) => name === entry.name)?.value;
        const target = check.inputs?.find(({ name }) => name === entry.name)?.value;

        if (typed !== undefined && target !== undefined) {
          const write = (number: number) =>
            formatMathAnswer({ language, unit: entry.unit ?? null, value: number });

          return {
            answerText: write(typed),
            correctAnswer: typed === target ? null : write(target),
          };
        }
      }

      const output = fields.outputs.find(({ id }) => id === check.output) ?? fields.outputs[0];

      if (!output?.states) {
        return;
      }

      const name = (number: number) =>
        output.states?.find((state) => state.value === number)?.label ?? null;

      return { answerText: name(value), correctAnswer: name(check.answer) };
    },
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
    submit: (fields, inputs, check) => {
      if (Object.keys(inputs).length !== fields.variables.length + (fields.events?.length ?? 0)) {
        return null;
      }

      const value = modelValue(fields, { inputs, output: check.output ?? null });
      const entry = fields.variables.find(({ control }) => control === "answer");
      return entry && value !== null ? (inputs[entry.name] ?? null) : value;
    },
  },
  description:
    "Operate a physical or quantitative model and watch it respond. For arranging or sorting independent pieces use a dedicated tool. With `shapes`, use named positions for movable parts, a stepper for small counts or a slider for a continuous guide. On/off switches (`events`) can change which parts appear. The drawing changes only when a control moves. Model motion with positions the learner controls, never a running animation. Give states in words and quantities in units. For planting depth, use the fixed repotting cutaway. Specify pot depth, root ball height, soil beneath and soil over the root ball, with no drawing instructions. For adjusting depth or level in layers, use a live cutaway with a private setup check. The learner sets two independent stacked amounts to place a boundary at the right height. Specify dimensions, two whole-unit steppers (step 1, up to 20 steps), all acceptable settings and a contrasting miss. Other numeric practice grades the final reading from the controls. For a measurement or count the learner types their result. No free drawing, recorded sequence or picking conclusions. For a relationship between numbers use a plot instead.",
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
  needsData: false,
  presentation: {
    exercise:
      "With sliders and a numeric check: the opening over the model, then one screen per slider the answer moves, each with where to put it, the last with the check's question as the goal to reach. With a choice check: the question under the model. With `setup`, switches, named positions or a typed count, the model is one screen of its own, with everything it needs on it.",
    result: "The explanation once it's there. Last, the whole tool to try.",
  },
  value: modelValue,
  verify: (fields) => [
    ...formulaModelIssues(fields),
    ...eventIssues(fields),
    ...plotIssues(fields),
  ],
  verifyCheck: modelProof,
  writtenFields: formulaModelFields
    .extend({ shapes: writtenShapes.optional() })
    .describe(
      "Give each variable a short label, initial value, range and step, with at most 1000 steps per slider. Events start at 0 and toggle to 1. Practice accepts only a numeric check with one reachable solution in inputs and the graded output id in output. If the skill requires interpreting the result and no numeric response can test it, write a standalone check with practiceGap. Never attach choices to the model. Every setting giving that reading passes. Start outside tolerance. Every output is visible live except the one replaced by a typed answer. Grade a configuration only when creating the effect is the original skill. A control that merely reveals evidence cannot grade a conclusion about it. For a configuration goal use just one output, normally the raw setting the learner controls. Even if the brief requests a meter, omit any output that computes the result for them, announces success or names the desired state. Ask about the effect in words. Grade the controlling variable directly. Never add a typed answer to repeat it. Ask for the observable outcome, never a code. Keep solution settings out of hints. Start the explanation with what the successful state shows and why. " +
        "Use setup only for a contact height controlled by two independently adjustable stacked amounts. Use two whole-number steppers (step 1, at most 20 steps), no events. Choose units that keep the full taught range reachable. Use one private output that is zero exactly when all taught conditions hold, with zero tolerance. Include both settings of one solution in inputs. Test every combination, especially the same total divided differently. Accept every height the lesson allows. Put fixed dimensions in the question. Keep the bridge and hints free of numbers, since even a given dimension may match a solution setting. Omit scale, reference line, target and computed readings. The result alone marks the contact point and accepted band. Explain the rule in the lesson's own words without assuming a particular error. " +
        "For drawings choose by meaning, even when the plan says slider. For named positions give the variable choices, one {label,value} for each stop including both ends. For a small whole-number range use control 'stepper' (up to 20 steps). Otherwise omit both for a slider. Use states on each categorical output, one {label,value} for each possible result. Give positions and states short names in words, never a numbered key or a unit. A measured quantity keeps its unit as a symbol or abbreviation that reads the same after any number (L, min, Ω). A count of things takes no unit, and its label names what is counted. " +
        "When the learner must supply a count or measurement, make the last variable control 'answer' with the measurement unit. Omit units for a count, including on the check. For an answer field the active title is check.question. Keep it short and include any required condition. This one blank numeric field replaces the graded readout. Include its value in check.inputs and make the graded formula just the answer variable name. The right value passes at any guide setting. Use this only when measuring by eye is enough. Choose values so that omitting any required measurement changes the answer beyond tolerance. Adjust the drawing and key together if needed. Use an initial placeholder outside tolerance. Never use it in the drawing or other readings. Leave counting and arithmetic to the learner. Keep a separate control that changes the drawing. " +
        "For planting depth always use setup.repotting, even when the brief requests shapes. Supply potDepth and rootHeight in the same unit as both controls. The app draws the drained pot, soil, roots and leaves. First control is the depth of soil beneath the root ball. The second measures extra soil over its top (fill 'over', sides open, or 'filled', sides already filled to the crown), or soil up the sides measured from its bottom (fill 'around', any excess covers the crown). Keep amounts nonnegative. Give alt and one short description per stop in ascending order for each control, describing the visible height or coverage without judging it. Omit shapes and y. Other height setups use shapes with conditional descriptions and setup.y for the vertical position of the centered contact. Omit plot, compareAt and image for all setups. For custom drawings draw the actual parts and their response in 320 × 200 from top left, y down. Keep the drawing simple. Use unlabeled marks with names in the controls, especially for moving parts. For independently positioned parts put each in its own row and use just a line or dot at each chosen position. A numeric formula can combine required positions. Use a separate row per part even if two can share a position. Put labels on separate rows outside all moving paths. Each text starts at its left baseline and needs at least 0.55 × max(11, size) units per character. Draw a container before its label and fit the entire label inside at every position. Never place independently moving labels in the same lane. Coordinates, sizes and opacity (0 to 1) are expression strings even for constants. Use variable and event names directly, never output ids. Use when with one control name and its visible values for alternate states. Lines end at (x2, y2), with an optional arrow there. A spectral line takes its wavelength in nm. Rectangles start at the top left, ellipses at their center. Keep sizes positive and everything within bounds at every setting. Trace every path and its endpoints, including crossings and gaps. Keep labels out of its way. Check alignment, scale and direction at both extremes and each switch state. In alt identify the initial state explicitly. Describe what changes in each item. " +
        "For a plot, plot.x names a slider and plot.y an output (default first of each), and compareAt marks an optional x value.",
    ),
});
