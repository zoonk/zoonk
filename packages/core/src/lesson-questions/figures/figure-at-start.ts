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

  const sliders = fields.variables.map(
    (variable) =>
      `- ${variable.label}: starts at ${withUnit(variable.initial, variable.unit)} (from ${withUnit(variable.min, variable.unit)} to ${withUnit(variable.max, variable.unit)})`,
  );

  const readouts = fields.outputs.map((output) => {
    const value = evaluateOrNull(output.formula, values);
    return `- ${output.label}: ${value === null ? "undefined" : withUnit(value, output.unit)}`;
  });

  const drawn = fields.shapes ? (drawShapes(fields.shapes, values) ?? []) : [];

  const marks = drawn.map(({ description, kind, opacity: _opacity, tone: _tone, ...mark }) => {
    const numbers = Object.entries(mark)
      .filter(([, value]) => value !== null && value !== undefined)
      .map(([key, value]) => `${key} ${typeof value === "number" ? round(value) : value}`)
      .join(", ");

    return `- ${kind}: ${numbers}${description ? `: ${description}` : ""}`;
  });

  const plot = fields.plot ? [`Plot: ${fields.plot.y} across ${fields.plot.x}`] : [];

  return [
    fields.title ? `Title: ${fields.title}` : null,
    fields.shapes ? `Alt text: ${fields.shapes.alt}` : null,
    "Sliders:",
    ...sliders,
    "Reads out at the start:",
    ...readouts,
    ...plot,
    ...(marks.length > 0 ? ["Draws at the start (320 wide, 200 tall, y down):", ...marks] : []),
  ]
    .filter((line) => line !== null)
    .join("\n");
}
