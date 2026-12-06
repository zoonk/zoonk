import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";

/**
 * The app draws charts and timelines from data, so the numbers always match the text. A writer
 * draws a chart or plot from made-up numbers, or picks a confirmed official table from `DATA` and
 * one of its cells per point; core then copies that table's values, unit and source into the
 * stored visual (`drawWrittenVisual`), so a writer never names a source itself.
 */
const LABEL_TARGET = 40;
const TITLE_TARGET = 120;
const DETAIL_TARGET = 240;
const CHART_UNIT_TARGET = 12;

const label = aimForCharacters(z.string(), LABEL_TARGET);
const title = aimForCharacters(z.string(), TITLE_TARGET);
const unit = aimForCharacters(z.string(), CHART_UNIT_TARGET).nullable();
const MIN_CATEGORIES = 2;
const MIN_EVENTS = 2;

const tableId = z.string().describe("The `id` of the `DATA` table every point is drawn from.");
const observationId = z.string().describe("The `id` of the table cell this point shows.");

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the kind first, then what the visual is about, then its data. */

const chartAbout = {
  kind: z.literal("chart"),
  chart: z.enum(["bar", "line"]),
  title,
  categoryLabel: label,
  valueLabel: label,
};

/** For a screen about a cropped axis; null lets the app choose (bars start at zero). */
const axisStart = z.number().nullable();
const categories = z.array(label).min(MIN_CATEGORIES);

const chartSeriesSchema = z.object({
  name: label,
  values: z.array(z.number()).min(MIN_CATEGORIES),
});

const tableSeriesSchema = z.object({
  name: label,
  observations: z.array(observationId).min(MIN_CATEGORIES),
});

const exampleChartSchema = z.object({
  ...chartAbout,
  /** Null for plain counts. */
  unit,
  axisStart,
  categories,
  series: z.array(chartSeriesSchema).min(1),
});

const tableChartSchema = z.object({
  ...chartAbout,
  axisStart,
  table: tableId,
  categories,
  series: z.array(tableSeriesSchema).min(1),
});

const plotPointSchema = z.strictObject({ x: z.number(), y: z.number(), label: label.nullable() });

const plotAbout = { kind: z.literal("plot"), title, xLabel: label, xUnit: unit, yLabel: label };

const plotMark = z.enum(["points", "line", "lineWithPoints"]);

const examplePlotSchema = z.strictObject({
  ...plotAbout,
  yUnit: unit,
  series: z
    .array(z.strictObject({ name: label, mark: plotMark, points: z.array(plotPointSchema).min(1) }))
    .min(1),
  references: z.array(z.strictObject({ label, y: z.number() })),
});

/** A table plot's `x` is the number its cell's row or column names (a year, an age). */
const tablePointSchema = z.strictObject({
  x: z.number(),
  observation: observationId,
  label: label.nullable(),
});

const tablePlotSchema = z.strictObject({
  ...plotAbout,
  table: tableId,
  series: z
    .array(
      z.strictObject({ name: label, mark: plotMark, points: z.array(tablePointSchema).min(1) }),
    )
    .min(1),
});

const timelineVisualSchema = z.object({
  kind: z.literal("timeline"),
  title,
  events: z
    .array(
      z.object({
        date: label,
        label: title,
        detail: aimForCharacters(z.string(), DETAIL_TARGET).nullable(),
      }),
    )
    .min(MIN_EVENTS),
});

const drawnFromSchema = z
  .object({ table: z.string(), sourceHash: z.string(), observations: z.array(z.array(z.string())) })
  .meta({ id: "VisualDrawnFrom" });

/** Visuals saved before tables existed have neither `sourceUrl` nor `drawnFrom`; core sets both on new ones. */
const drawnSource = {
  source: title
    .nullable()
    .meta({
      description:
        'Who published the official table the values were copied from, and in which publication, such as "IBGE, Censo Demográfico 2022"; null when the values are a made-up example',
    }),
  sourceUrl: z
    .url({ protocol: /^https?$/u })
    .nullable()
    .optional()
    .meta({ description: "The official page of that table; null or absent for example data" }),
  drawnFrom: drawnFromSchema
    .nullable()
    .optional()
    .meta({
      description:
        "The confirmed table and its cells the values were copied from, one list of cell ids per series in the order of its values or points; null or absent for example data",
    }),
};

const chartVisualSchema = exampleChartSchema.extend(drawnSource);
const plotVisualSchema = examplePlotSchema.extend(drawnSource);

/* oxlint-enable eslint/sort-keys */

/**
 * What a lesson, question or set writer returns. A plain union, not a discriminated one:
 * structured outputs accept `anyOf` but reject the `oneOf` a discriminated union becomes.
 */
export const writtenVisualSchema = z.union([
  exampleChartSchema,
  tableChartSchema,
  timelineVisualSchema,
  examplePlotSchema,
  tablePlotSchema,
]);

export const writtenChallengeVisualSchema = z.union([
  exampleChartSchema.strict().extend({ series: z.array(chartSeriesSchema.strict()).min(1) }),
  tableChartSchema.strict().extend({ series: z.array(tableSeriesSchema.strict()).min(1) }),
  examplePlotSchema,
  tablePlotSchema,
]);

/** A visual as it's stored and sent to the apps. */
export const lessonVisualSchema = z.union([
  chartVisualSchema,
  timelineVisualSchema,
  plotVisualSchema,
]);

export const challengeVisualSchema = z.union([
  chartVisualSchema.strict().extend({ series: z.array(chartSeriesSchema.strict()).min(1) }),
  plotVisualSchema,
]);

export type WrittenVisual = z.infer<typeof writtenVisualSchema>;
export type TableChart = z.infer<typeof tableChartSchema>;
export type TablePlot = z.infer<typeof tablePlotSchema>;
export type DrawnFrom = z.infer<typeof drawnFromSchema>;
export type LessonVisual = z.infer<typeof lessonVisualSchema>;
export type ChallengeVisual = z.infer<typeof challengeVisualSchema>;
export type PlotVisual = z.infer<typeof plotVisualSchema>;
export type ChartVisual = z.infer<typeof chartVisualSchema>;
export type TimelineVisual = z.infer<typeof timelineVisualSchema>;
