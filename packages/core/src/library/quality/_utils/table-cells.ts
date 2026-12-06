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
export function readCell({
  id,
  table,
  what,
}: {
  id: string;
  table: ConfirmedDataTable;
  what: string;
}): CellRead {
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

/** The numbers a cell's row and column name, such as the year of "2022" or the ages of "15 a 19 anos". */
export function cellLabelNumbers(observation: DataObservation): number[] {
  const labels = [observation.row, observation.column ?? ""].join(" ");
  return [...labels.matchAll(LABEL_NUMBER)].map((match) => Number(match[0].replace(",", ".")));
}

export function toTableSourceVersion(table: ConfirmedDataTable): SourceVersion {
  return { contentHash: table.sourceHash, sourceId: table.sourceId };
}
