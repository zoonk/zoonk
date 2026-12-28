import { z } from "zod";
import { cellLabelNumbers } from "../../quality/_utils/table-cells";
import { idSchema, labelSchema, uniqueIdsSchema } from "../../steps/contract/content-schemas";
import { aimForItems, unitSchema } from "../activity-schemas";
import { type DrawnCells, defineActivityTemplate } from "../define-activity-template";
import { issue } from "./_utils/template-helpers";

const POINTS_TARGET = 200;
const SPANS_TARGET = 6;
const PERCENT = 100;

const chartPointSchema = z.object({ x: z.number(), y: z.number() }).strict();

const chartReaderFields = z
  .object({
    points: z.array(chartPointSchema).min(3).describe(aimForItems(POINTS_TARGET)),
    spans: uniqueIdsSchema(
      z.object({ from: z.number(), id: idSchema, label: labelSchema, to: z.number() }).strict(),
      { min: 1 },
    ).describe(aimForItems(SPANS_TARGET)),
    statistic: z.enum(["change", "percentChange", "ratePerUnit"]),
    xIsHour: z
      .boolean()
      .optional()
      .describe("True when x is a clock hour of the day (0 through 23), not elapsed time."),
    xLabel: labelSchema,
    yLabel: labelSchema,
    yUnit: unitSchema.optional(),
  })
  .strict();

type ChartReaderFields = z.output<typeof chartReaderFields>;

function measureSpan(fields: ChartReaderFields, spanId: string | null): number | null {
  const span = spanId ? fields.spans.find((item) => item.id === spanId) : fields.spans[0];
  const start = fields.points.find((point) => point.x === span?.from)?.y;
  const end = fields.points.find((point) => point.x === span?.to)?.y;

  if (!span || start === undefined || end === undefined) {
    return null;
  }

  if (fields.statistic === "change") {
    return end - start;
  }

  if (fields.statistic === "ratePerUnit") {
    return (end - start) / (span.to - span.from);
  }

  return start === 0 ? null : ((end - start) / start) * PERCENT;
}

const HOURS_PER_DAY = 24;

function chartIssues(fields: ChartReaderFields) {
  const xs = fields.points.map((point) => point.x);

  return [
    fields.xIsHour === true &&
      xs.some((x) => !Number.isInteger(x) || x < 0 || x >= HOURS_PER_DAY) &&
      issue(
        "inconsistentFields",
        "fields.points",
        "Clock hours must be whole numbers from 0 to 23",
      ),
    xs.some((x, index) => index > 0 && x <= (xs[index - 1] ?? x)) &&
      issue("inconsistentFields", "fields.points", "Points must be sorted by x without repeats"),
    ...fields.spans.map(
      (span, index) =>
        (span.from >= span.to || !xs.includes(span.from) || !xs.includes(span.to)) &&
        issue(
          "inconsistentFields",
          `fields.spans.${index}`,
          "A span must start and end on data points",
        ),
    ),
  ].filter((item) => item !== false);
}

function chartPlacementProblems(fields: ChartReaderFields, { cells }: DrawnCells): string[] {
  return fields.points.flatMap((point, index) => {
    const cell = cells[index];
    const numbers = cell ? cellLabelNumbers(cell) : [];

    return !cell || numbers.includes(point.x)
      ? []
      : [
          `Point ${index + 1} sits at x ${point.x}, but its cell "${cell.id}" (${cell.row}) names ${numbers.length > 0 ? numbers.join(", ") : "no number"}: place each point at the number its cell's row or column names.`,
        ];
  });
}

export const chartReaderTemplate = defineActivityTemplate({
  checks: ["choice", "numeric"],
  description:
    "Measure spans on a chart to see a trend, like the rise of CO₂ speeding up. Code measures the span named in `output` (or the first) with the chosen statistic. Fills: the dataset (each point's `y` drawn from a `DATA` table's cell, with `x` the year or number that cell's row names, or made-up numbers marked as an example), axis labels, which spans can be measured, the check question and the why.",
  drawsData: {
    count: (fields) => fields.points.length,
    fill: (fields, { cells, unit }) => ({
      ...fields,
      points: fields.points.map((point, index) => ({
        x: point.x,
        y: cells[index]?.value ?? point.y,
      })),
      yUnit: unit ?? undefined,
    }),
    problems: (fields, drawn) => chartPlacementProblems(fields, drawn),
  },
  fields: chartReaderFields,
  id: "chartReader",
  needsData: true,
  presentation: {
    exercise:
      "With two spans or more, one that isn't asked about is measured first. Then the asked span is marked with its two readings, and its change is left to work out.",
    result: "Target span and measurement.",
  },
  value: (fields, target) => measureSpan(fields, target.output),
  verify: (fields) => chartIssues(fields),
});
