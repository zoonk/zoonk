import { formatMathAnswer } from "@zoonk/utils/math-answer";
import { evaluateOrNull } from "../../library/activities/templates/_utils/template-helpers";
import { drawShapes } from "../../library/activities/templates/shapes";
import { type FigureContent } from "../teaching-change-contract";

const DIGITS = 4;

function round(value: number): number {
  return Number(value.toPrecision(DIGITS));
}

/**
 * A figure as it first shows, in words a checker reads: its sliders at their start, what it reads
 * out there and every mark it draws with its numbers. Other templates are given as their fields.
 */
export function describeFigureAtStart(content: FigureContent, language: string): string {
  if (content.template !== "formulaModel") {
    return JSON.stringify(content.fields);
  }

  const withUnit = (value: number, unit?: string) =>
    formatMathAnswer({ language, unit: unit ?? null, value });

  const { fields } = content;
  const events = Object.fromEntries((fields.events ?? []).map((event) => [event.name, 0]));

  const values = {
    ...events,
    ...Object.fromEntries(fields.variables.map((variable) => [variable.name, variable.initial])),
  };

  const sliders = fields.variables.map((variable) => {
    const { choices, initial, label, max, min, unit } = variable;
    const selected = choices?.find((choice) => choice.value === initial);

    if (selected) {
      return `- ${label}: starts at ${selected.label}`;
    }

    const step = fields.shapes ? "" : `, step ${withUnit(variable.step, unit)}`;
    return `- ${label}: starts at ${withUnit(initial, unit)} (from ${withUnit(min, unit)} to ${withUnit(max, unit)}${step})`;
  });

  const readouts = fields.outputs.map((output) => {
    const value = evaluateOrNull(output.formula, values);
    const state = output.states?.find((entry) => entry.value === value);
    return `- ${output.label}: ${state?.label ?? (value === null ? "undefined" : withUnit(value, output.unit))}`;
  });

  const drawn = fields.shapes ? (drawShapes(fields.shapes, values) ?? []) : [];

  const marks = drawn.map(({ description, kind, opacity: _opacity, tone: _tone, ...mark }) => {
    const numbers = Object.entries(mark)
      .filter(([, value]) => value !== null && value !== undefined)
      .map(([key, value]) => `${key} ${typeof value === "number" ? round(value) : value}`)
      .join(", ");

    return `- ${kind}: ${numbers}${description ? `: ${description}` : ""}`;
  });

  const axis = fields.variables.find((item) => item.name === fields.plot?.x) ?? fields.variables[0];
  const output = fields.outputs.find((item) => item.id === fields.plot?.y) ?? fields.outputs[0];

  return [
    fields.title ? `Title: ${fields.title}` : null,
    fields.shapes ? `Alt text: ${fields.shapes.alt}` : null,
    "Sliders:",
    ...sliders,
    "Reads out at the start:",
    ...readouts,
    !fields.shapes && axis && output
      ? `Plot: ${output.label} = ${output.formula} across ${axis.name} (${axis.label})`
      : null,
    ...(fields.shapes
      ? []
      : fields.outputs
          .filter((item) => item !== output)
          .map((item) => `Readout: ${item.label} = ${item.formula}`)),
    ...(marks.length > 0 ? ["Draws at the start (320 wide, 200 tall, y down):", ...marks] : []),
  ]
    .filter((line) => line !== null)
    .join("\n");
}
