import { isDeepStrictEqual } from "node:util";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { collectJsonStrings, isJsonObject } from "@zoonk/utils/json";
import { findUnboundSourceCredit } from "../quality/_utils/source-credit";
import {
  type DataTables,
  findRepeatedCells,
  findTable,
  readCell,
  readObservation,
} from "../quality/_utils/table-cells";
import { writtenActivityDataSchema } from "./activity-schemas";
import { getActivityTemplate } from "./activity-templates";

export type DrawnActivity = {
  content: unknown;
  problems: string[];
  table: ConfirmedDataTable | null;
};

function toCitation(table: ConfirmedDataTable) {
  const title = table.publication.includes(table.period)
    ? table.publication
    : `${table.publication}, ${table.period}`;

  return { publisher: table.publisher, title, url: table.url };
}

function drawFromTable({
  binding,
  content,
  table,
}: {
  binding: { observations: string[]; table: string };
  content: Record<string, unknown>;
  table: ConfirmedDataTable;
}): DrawnActivity {
  const template = getActivityTemplate(String(content.template));

  if (!template?.drawsData) {
    return {
      content,
      problems: [
        `The ${String(content.template)} activity can't show a table's cells: set its \`data\` to \`{ "isExample": true }\` and keep its numbers a made-up example that names no source.`,
      ],
      table: null,
    };
  }

  const readValue = template.id === "mapExplorer" ? readObservation : readCell;

  const reads = binding.observations.map((id) =>
    readValue({ id, table, what: "The activity's data" }),
  );

  const readProblems = [
    ...reads.flatMap((read) => (read.ok ? [] : [read.problem])),
    ...findRepeatedCells(binding.observations).map(
      (id) => `The activity's data shows cell "${id}" twice: each value shows its own cell.`,
    ),
  ];

  if (readProblems.length > 0) {
    return { content, problems: readProblems, table };
  }

  const drawn = template.drawData(content.fields, {
    cells: reads.flatMap((read) => (read.ok ? [read.observation] : [])),
    language: table.language,
    unit: table.unit,
  });

  if (!drawn || drawn.problems.length > 0) {
    return { content, problems: drawn?.problems ?? [], table };
  }

  return {
    content: {
      ...content,
      data: {
        drawnFrom: {
          observations: binding.observations,
          sourceHash: table.sourceHash,
          table: table.id,
        },
        source: toCitation(table),
      },
      fields: drawn.fields,
    },
    problems: [],
    table,
  };
}

export function getActivitySourceCredit(content: unknown): string | null {
  if (!isJsonObject(content)) {
    return null;
  }

  const { data: _data, ...visible } = content;
  return findUnboundSourceCredit({ texts: collectJsonStrings(visible) });
}

/**
 * Fills an activity whose `data` names a `DATA` table's cells with those cells' values, and names
 * the table as its source. Other content comes back unchanged, for validation to judge.
 */
export function drawActivityData({
  content,
  tables,
}: {
  content: unknown;
  tables: DataTables;
}): DrawnActivity {
  if (!isJsonObject(content)) {
    return { content, problems: [], table: null };
  }

  const credit = getActivitySourceCredit(content);

  if (credit) {
    return { content, problems: [credit], table: null };
  }

  const parsed = writtenActivityDataSchema.optional().safeParse(content.data);

  if (!parsed.success) {
    return {
      content,
      problems: ["The activity's data must name a table and its cells or be marked as an example."],
      table: null,
    };
  }

  if (!parsed.data || !("table" in parsed.data)) {
    return { content, problems: [], table: null };
  }

  const binding = parsed.data;
  const found = findTable({ id: binding.table, tables, what: "The activity's data" });

  return found.ok
    ? drawFromTable({ binding, content, table: found.table })
    : { content, problems: [found.problem], table: null };
}

export function checkDrawnActivityData({
  content,
  tables,
}: {
  content: unknown;
  tables: DataTables;
}): string[] {
  if (!isJsonObject(content) || !isJsonObject(content.data) || !content.data.source) {
    return [];
  }

  const { drawnFrom } = content.data;

  if (!isJsonObject(drawnFrom) || typeof drawnFrom.table !== "string") {
    return [
      'The activity names a source but isn\'t drawn from a `DATA` table: draw it from a table (`{ "table", "observations" }`) or mark it as an example (`{ "isExample": true }`).',
    ];
  }

  const redrawn = drawActivityData({
    content: { ...content, data: { observations: drawnFrom.observations, table: drawnFrom.table } },
    tables,
  });

  if (redrawn.problems.length > 0) {
    return redrawn.problems;
  }

  return isDeepStrictEqual(redrawn.content, content)
    ? []
    : [
        `The activity's values or source differ from what table "${drawnFrom.table}" publishes for its cells: draw them again from the table.`,
      ];
}
