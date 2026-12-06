import { isDeepStrictEqual } from "node:util";
import {
  type ConfirmedDataTable,
  type DataObservation,
} from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import {
  type ChartVisual,
  type DrawnFrom,
  type LessonVisual,
  type PlotVisual,
  type TableChart,
  type TablePlot,
  type WrittenVisual,
} from "@zoonk/ai/tasks/visuals/visual-schema";
import {
  type DataTables,
  cellLabelAt,
  cellLabelNumbers,
  chartLabels,
  findRepeatedCells,
  findTable,
  formatTableSource,
  readCell,
  toTableSourceVersion,
} from "./table-cells";

export type DrawnVisual = {
  problems: string[];
  table: ConfirmedDataTable | null;
  visual: LessonVisual | null;
};

type TablePoint = TablePlot["series"][number]["points"][number];

/** What a writer can't set: these come from the table, or are null for made-up numbers. */
function tableFields({
  observations,
  table,
}: {
  observations: string[][];
  table: ConfirmedDataTable;
}) {
  return {
    drawnFrom: { observations, sourceHash: table.sourceHash, table: table.id } satisfies DrawnFrom,
    source: formatTableSource(table),
    sourceUrl: table.url,
  };
}

const EXAMPLE_FIELDS = { drawnFrom: null, source: null, sourceUrl: null } as const;

function namedSource(visual: object): string | null {
  return "source" in visual && typeof visual.source === "string" && visual.source.trim()
    ? visual.source
    : null;
}

function unbackedSourceProblem({ kind, source }: { kind: string; source: string }): string {
  return `The ${kind} names a source ("${source}") but isn't drawn from a \`DATA\` table: draw it from a table in \`DATA\` (its \`table\` and one cell per point), or make it a made-up example that names no source.`;
}

function repeatedCellProblems({ ids, kind }: { ids: readonly string[]; kind: string }): string[] {
  return findRepeatedCells(ids).map(
    (id) => `The ${kind} shows cell "${id}" twice: each point shows its own cell.`,
  );
}

/** Problems for every cell that can't be drawn; otherwise each id's published cell, in order. */
function readCells({
  ids,
  table,
  what,
}: {
  ids: readonly string[];
  table: ConfirmedDataTable;
  what: string;
}): { cells: DataObservation[]; problems: string[] } {
  const reads = ids.map((id) => readCell({ id, table, what }));

  return {
    cells: reads.flatMap((read) => (read.ok ? [read.observation] : [])),
    problems: reads.flatMap((read) => (read.ok ? [] : [read.problem])),
  };
}

function cellValue(cell: DataObservation | undefined): number {
  if (cell?.value === null || cell?.value === undefined) {
    throw new Error("A drawn cell has no value; read it with readCells first.");
  }

  return cell.value;
}

function drawTableChart({
  tables,
  visual,
}: {
  tables: DataTables;
  visual: TableChart;
}): DrawnVisual {
  const found = findTable({ id: visual.table, tables, what: "The chart" });

  if (!found.ok) {
    return { problems: [found.problem], table: null, visual: null };
  }

  const { table } = found;

  const series = visual.series.map((entry) => ({
    name: entry.name,
    ...readCells({ ids: entry.observations, table, what: `The chart's series "${entry.name}"` }),
  }));

  const problems = [
    ...series.flatMap((entry) => entry.problems),
    ...repeatedCellProblems({
      ids: visual.series.flatMap((entry) => entry.observations),
      kind: "chart",
    }),
  ];

  if (problems.length > 0) {
    return { problems, table, visual: null };
  }

  const labels = chartLabels({ series, table });

  if (!labels) {
    return {
      problems: [
        "Each chart series must use the same distinct row or column labels in the same order and share one label on the other axis.",
      ],
      table,
      visual: null,
    };
  }

  const { series: _series, table: _table, ...about } = visual;

  const drawn: ChartVisual = {
    ...about,
    ...tableFields({ observations: visual.series.map((entry) => entry.observations), table }),
    categories: labels.categories,
    series: series.map((entry, index) => ({
      name: labels.names[index] ?? table.measure,
      values: entry.cells.map((cell) => cellValue(cell)),
    })),
    unit: table.unit,
  };

  return { problems: [], table, visual: drawn };
}

function placementProblem({
  cell,
  point,
  series,
}: {
  cell: DataObservation | undefined;
  point: TablePoint;
  series: string;
}): string | null {
  const numbers = cell ? cellLabelNumbers(cell) : [];

  if (!cell || numbers.includes(point.x)) {
    return null;
  }

  return numbers.length === 0
    ? `Plot series "${series}" shows cell "${point.observation}", whose row and column name no number to place it at: draw this table as a chart.`
    : `Plot series "${series}" places cell "${point.observation}" at x ${point.x}, but its row and column name ${numbers.join(", ")}: place it at the number they name.`;
}

function drawTablePlot({ tables, visual }: { tables: DataTables; visual: TablePlot }): DrawnVisual {
  const found = findTable({ id: visual.table, tables, what: "The plot" });

  if (!found.ok) {
    return { problems: [found.problem], table: null, visual: null };
  }

  const { table } = found;

  const series = visual.series.map((entry) => ({
    ...entry,
    ...readCells({
      ids: entry.points.map((point) => point.observation),
      table,
      what: `Plot series "${entry.name}"`,
    }),
  }));

  const read = series.flatMap((entry) => entry.problems);

  const placements =
    read.length > 0
      ? []
      : series.flatMap((entry) =>
          entry.points.flatMap(
            (point, index) =>
              placementProblem({ cell: entry.cells[index], point, series: entry.name }) ?? [],
          ),
        );

  const problems = [
    ...read,
    ...placements,
    ...repeatedCellProblems({
      ids: visual.series.flatMap((entry) => entry.points.map((point) => point.observation)),
      kind: "plot",
    }),
  ];

  if (problems.length > 0) {
    return { problems, table, visual: null };
  }

  const { series: _series, table: _table, ...about } = visual;

  const drawn: PlotVisual = {
    ...about,
    ...tableFields({
      observations: visual.series.map((entry) => entry.points.map((point) => point.observation)),
      table,
    }),
    references: [],
    series: series.map((entry) => ({
      mark: entry.mark,
      name: entry.name,
      points: entry.points.map((point, index) => ({
        label: point.label === null ? null : cellLabelAt({ cell: entry.cells[index], x: point.x }),
        x: point.x,
        y: cellValue(entry.cells[index]),
      })),
    })),
    yUnit: table.unit,
  };

  return { problems: [], table, visual: drawn };
}

/**
 * Fills a visual drawn from a confirmed table with that table's values, unit and source, and
 * reports what keeps it from being drawn. Callers draw before their other visual checks, and again
 * after any fix; `visual` is null when the problems leave nothing honest to draw.
 */
export function drawWrittenVisual({
  tables,
  visual,
}: {
  tables: DataTables;
  visual: WrittenVisual;
}): DrawnVisual {
  if ("table" in visual) {
    return visual.kind === "chart"
      ? drawTableChart({ tables, visual })
      : drawTablePlot({ tables, visual });
  }

  if (visual.kind === "timeline") {
    return { problems: [], table: null, visual };
  }

  const source = namedSource(visual);

  return {
    problems: source ? [unbackedSourceProblem({ kind: visual.kind, source })] : [],
    table: null,
    visual: { ...visual, ...EXAMPLE_FIELDS },
  };
}

function toTableVisual({
  drawnFrom,
  visual,
}: {
  drawnFrom: DrawnFrom;
  visual: ChartVisual | PlotVisual;
}): TableChart | TablePlot {
  if (visual.kind === "chart") {
    return {
      axisStart: visual.axisStart,
      categories: visual.categories,
      categoryLabel: visual.categoryLabel,
      chart: visual.chart,
      kind: "chart",
      series: visual.series.map((entry, index) => ({
        name: entry.name,
        observations: drawnFrom.observations[index] ?? [],
      })),
      table: drawnFrom.table,
      title: visual.title,
      valueLabel: visual.valueLabel,
    };
  }

  return {
    kind: "plot",
    series: visual.series.map((entry, index) => ({
      mark: entry.mark,
      name: entry.name,
      points: entry.points.map((point, position) => ({
        label: point.label,
        observation: drawnFrom.observations[index]?.[position] ?? "",
        x: point.x,
      })),
    })),
    table: drawnFrom.table,
    title: visual.title,
    xLabel: visual.xLabel,
    xUnit: visual.xUnit,
    yLabel: visual.yLabel,
  };
}

/**
 * Checks a visual already in its stored shape, such as a staff replacement or a challenge's
 * finished case: a named source needs the table and cells it was drawn from, and the stored values,
 * unit and source must be what drawing those cells again gives.
 */
export function checkDrawnVisual({
  tables,
  visual,
}: {
  tables: DataTables;
  visual: LessonVisual;
}): string[] {
  if (visual.kind === "timeline") {
    return [];
  }

  const { drawnFrom } = visual;

  if (!drawnFrom) {
    return visual.source
      ? [unbackedSourceProblem({ kind: visual.kind, source: visual.source })]
      : [];
  }

  const redrawn = drawWrittenVisual({ tables, visual: toTableVisual({ drawnFrom, visual }) });

  if (!redrawn.visual) {
    return redrawn.problems;
  }

  return isDeepStrictEqual(redrawn.visual, visual)
    ? []
    : [
        `The ${visual.kind}'s labels, values, unit, source or reference lines differ from what table "${drawnFrom.table}" publishes for its cells: draw them again from the table.`,
      ];
}

/** The source versions the drawn visuals read, so a change to a table's source flags them. */
export function listDrawnSources(tables: readonly (ConfirmedDataTable | null)[]) {
  const used = new Map(
    tables.flatMap((table) => (table ? [[table.id, toTableSourceVersion(table)] as const] : [])),
  );

  return [...used.values()];
}

const SOURCE_CREDIT =
  /(?:^|[\s([—–-])(?:fontes?|sources?|fuentes?|quellen?|data source|adaptado de|adapted from)\s*:/imu;

/**
 * A made-up chart or plot shown beside words that credit a source ("Fonte: IBGE"): the source the
 * writer can't put in `source` reappears in the text, so code catches it the same way.
 */
export function findMadeUpSourceCredit({
  texts,
  visual,
}: {
  texts: readonly string[];
  visual: { kind: string; source?: string | null } | null;
}): string | null {
  const madeUp = visual !== null && visual.kind !== "timeline" && !visual.source;
  const lines = madeUp ? texts.flatMap((text) => text.split("\n")) : [];
  const credit = lines.find((line) => SOURCE_CREDIT.test(line));

  return credit === undefined
    ? null
    : `Its words credit a source ("${credit.trim()}") for the made-up numbers of its ${visual?.kind}: name no source for an example, or draw the ${visual?.kind} from a \`DATA\` table, which names its source itself.`;
}
