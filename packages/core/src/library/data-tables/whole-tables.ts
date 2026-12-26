import "server-only";
import { normalizeContentType } from "@zoonk/utils/upload";
import { type OfficeContentNode } from "officeparser";
import { OFFICE_LIMITS } from "../sources/parse-document";
import { OFFICE_TABLE_TYPES, placeCell, readSheetFacts } from "./data-grids";
import { findTableNodes } from "./tagged-data-tables";

/** Thrown before anything is cut: a list read in part says of whoever is on the rest that they aren't on it. */
export class ListTooLongError extends Error {
  override name = "ListTooLongError";
}

export type ListLimits = { cell: number; columns: number; rows: number };

type WholeTable = {
  isHidden: boolean;
  /** Of a workbook alone. */
  name: string | null;
  /** The ones with something in them. */
  rows: string[][];
};

export type WholeDocument = {
  /** A page with nothing written on it, such as a scan among the others. */
  hasEmptyPage: boolean;
  /** What stands outside the tables, a line each. Empty for a workbook, which has nothing there. */
  lines: string[];
  tables: WholeTable[];
};

/** What Excel's formats say of cells with nothing in them never counts. */
function toRows(table: OfficeContentNode, limits: ListLimits): string[][] {
  const lines = (table.children ?? []).filter(({ type }) => type === "row");

  const placed = lines.flatMap((line, row) => {
    let next = 0;

    return (line.children ?? [])
      .filter(({ type }) => type === "cell")
      .map((node) => {
        const { cell, col, colSpan, ...at } = placeCell({ node, position: { col: next, row } });
        next = col + colSpan;
        return { col, row: at.row, text: cell.day ?? cell.printed };
      })
      .filter(({ text }) => text !== "");
  });

  if (placed.some(({ col, text }) => col >= limits.columns || text.length > limits.cell)) {
    throw new ListTooLongError("A cell is past what a list has");
  }

  const byRow = Map.groupBy(placed, ({ row }) => row);

  if (byRow.size > limits.rows) {
    throw new ListTooLongError("More lines than a list has");
  }

  const width = placed.reduce((most, { col }) => Math.max(most, col + 1), 0);

  return [...byRow]
    .toSorted(([a], [b]) => a - b)
    .map(([, cells]) => {
      const textAt = new Map(cells.map(({ col, text }) => [col, text]));
      return Array.from({ length: width }, (_, col) => textAt.get(col) ?? "");
    });
}

function hasTable(node: OfficeContentNode): boolean {
  return findTableNodes([node]).length > 0;
}

function readLines(nodes: readonly OfficeContentNode[]): string[] {
  return nodes.flatMap((node) => {
    if (node.type === "table" || node.type === "sheet") {
      return [];
    }

    return node.type === "page" || hasTable(node)
      ? readLines(node.children ?? [])
      : (node.text ?? "").split("\n");
  });
}

function isEmptyPage({ text, type }: OfficeContentNode): boolean {
  return type === "page" && !text?.trim();
}

/**
 * Every table of a file somebody sent, and the lines around them. Nothing is left out without a word: past the limits
 * it throws. A table that only a PDF's layout shows is one too, and so is a single column, since somebody checks every
 * row before it counts.
 */
export async function readWholeTables(
  { bytes, contentType }: { bytes: Uint8Array; contentType: string },
  limits: ListLimits,
): Promise<WholeDocument> {
  const fileType = OFFICE_TABLE_TYPES[normalizeContentType(contentType)];

  if (!fileType) {
    return { hasEmptyPage: false, lines: [], tables: [] };
  }

  const { parseOffice } = await import("officeparser");

  const { content } = await parseOffice(Buffer.from(bytes), {
    ...OFFICE_LIMITS,
    extractAttachments: false,
    fileType,
    ignoreComments: true,
  });

  const tables: WholeTable[] = [];
  let left = limits.rows;

  // They share the lines a list may have, counted before the next one is filled out.
  for (const node of findTableNodes(content)) {
    const { sheet } = readSheetFacts(node);
    const isHidden = sheet?.isHidden ?? false;
    const rows = isHidden ? [] : toRows(node, { ...limits, rows: left });

    left -= rows.length;
    tables.push({ isHidden, name: sheet?.name ?? null, rows });
  }

  return {
    hasEmptyPage: content.some((node) => isEmptyPage(node)),
    lines: readLines(content).filter((line) => line.trim() !== ""),
    tables,
  };
}
