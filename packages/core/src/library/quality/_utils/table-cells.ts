import {
  type ConfirmedDataTable,
  type DataObservation,
} from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type SourceVersion } from "../../sources/content-review-flags";

export type DataTables = readonly ConfirmedDataTable[];

export type CellRead =
  | { observation: DataObservation; ok: true; value: number }
  | { ok: false; problem: string };

/** "IBGE, Censo Demográfico 2022": the period joins only when the publication doesn't name it. */
export function formatTableSource(table: ConfirmedDataTable): string {
  const parts = table.publication.includes(table.period)
    ? [table.publisher, table.publication]
    : [table.publisher, table.publication, table.period];

  return parts.join(", ");
}

export function findTable({
  id,
  tables,
  what,
}: {
  id: string;
  tables: DataTables;
  what: string;
}): { ok: true; table: ConfirmedDataTable } | { ok: false; problem: string } {
  const table = tables.find((candidate) => candidate.id === id);

  if (table) {
    return { ok: true, table };
  }

  return {
    ok: false,
    problem:
      tables.length === 0
        ? `${what} is drawn from table "${id}", but no \`DATA\` is given: make it a made-up example that names no source.`
        : `${what} is drawn from table "${id}", which isn't in \`DATA\`: draw it from a \`DATA\` table by its \`id\`, or make it a made-up example that names no source.`,
  };
}

function describeCell(observation: DataObservation): string {
  return observation.column ? `${observation.row}, ${observation.column}` : observation.row;
}

/** Each point is the one cell it names, never a cell found by its value. */
export function readObservation({
  id,
  table,
  what,
}: {
  id: string;
  table: ConfirmedDataTable;
  what: string;
}): { ok: true; observation: DataObservation } | { ok: false; problem: string } {
  const observation = table.observations.find((candidate) => candidate.id === id);

  if (!observation) {
    return {
      ok: false,
      problem: `${what} shows cell "${id}", which table "${table.id}" doesn't have: use one of its cell ids.`,
    };
  }

  if (observation.status !== "value") {
    return {
      ok: false,
      problem: `${what} shows cell "${id}" (${describeCell(observation)}), which table "${table.id}" publishes as ${observation.status} ("${observation.printed}"): leave that point out, since a missing figure is never drawn as a number.`,
    };
  }

  return { observation, ok: true };
}

export function readCell(input: Parameters<typeof readObservation>[0]): CellRead {
  const result = readObservation(input);

  if (!result.ok) {
    return result;
  }

  const { observation } = result;
  const { id, table, what } = input;

  if (observation.value === null) {
    return {
      ok: false,
      problem: `${what} shows cell "${id}" (${describeCell(observation)}), which table "${table.id}" publishes as a category ("${observation.printed}"), not a number: a chart, plot or activity draws only numbers.`,
    };
  }

  return { observation, ok: true, value: observation.value };
}

export function findRepeatedCells(ids: readonly string[]): string[] {
  return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
}

const LABEL_NUMBER = /-?\d+(?:[.,]\d+)?/gu;

function labelNumbers(label: string): number[] {
  return [...label.matchAll(LABEL_NUMBER)].map((match) => Number(match[0].replace(",", ".")));
}

export function cellLabelNumbers(observation: DataObservation): number[] {
  return [...labelNumbers(observation.row), ...labelNumbers(observation.column ?? "")];
}

export function cellLabelAt({
  cell,
  x,
}: {
  cell: DataObservation | undefined;
  x: number;
}): string | null {
  return (
    [cell?.row, cell?.column].find((label) => label && labelNumbers(label).includes(x)) ?? null
  );
}

type ChartLabels = { categories: string[]; names: string[] };

function labelsAlong({
  category,
  series,
  table,
}: {
  category: "row" | "column";
  series: readonly { cells: DataObservation[] }[];
  table: ConfirmedDataTable;
}): ChartLabels | null {
  const name = category === "row" ? "column" : "row";

  const labels = series.map(({ cells }) => ({
    categories: cells.flatMap((cell) => cell[category] ?? []),
    names: [...new Set(cells.map((cell) => cell[name]))],
  }));

  const categories = labels[0]?.categories ?? [];

  if (
    categories.length < 2 ||
    categories.length !== new Set(categories).size ||
    labels.some(
      (label, index) =>
        label.names.length !== 1 ||
        (series.length > 1 && !label.names[0]) ||
        label.categories.length !== series[index]?.cells.length ||
        label.categories.some((entry, position) => entry !== categories[position]),
    )
  ) {
    return null;
  }

  const names = labels.map((label) => label.names[0] ?? table.measure);

  return names.length === new Set(names).size ? { categories, names } : null;
}

export function chartLabels({
  series,
  table,
}: {
  series: readonly { cells: DataObservation[] }[];
  table: ConfirmedDataTable;
}): ChartLabels | null {
  return (
    labelsAlong({ category: "row", series, table }) ??
    labelsAlong({ category: "column", series, table })
  );
}

export function toTableSourceVersion(table: ConfirmedDataTable): SourceVersion {
  return { contentHash: table.sourceHash, sourceId: table.sourceId };
}
