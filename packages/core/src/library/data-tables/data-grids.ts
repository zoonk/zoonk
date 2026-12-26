import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { normalizeContentType } from "@zoonk/utils/upload";
import { type OfficeContentNode, type SupportedFileType } from "officeparser";
import { decodePage } from "../sources/decode-page";
import { OFFICE_LIMITS } from "../sources/parse-document";
import { DATA_OFFICE_TYPES, isJsonDocumentType } from "../sources/source-contract";
import { DOCX_CONTENT_TYPE, PDF_CONTENT_TYPE, PPTX_CONTENT_TYPE } from "../sources/source-limits";
import { findTableNodes, listTaggedTables, pickTaggedPdfTables } from "./tagged-data-tables";

/**
 * A cell where the artifact put it. `machine` is the number a JSON value or a spreadsheet's number
 * cell holds. Every position of a merged area is `merged`, and the positions after its first are
 * `covered` and repeat its text, so headers read right but no observation comes from a fused cell.
 */
export type DataCell = {
  covered: boolean;
  /** The day a spreadsheet's date cell holds, however it shows it. */
  day?: string;
  machine: number | null;
  merged: boolean;
  printed: string;
};

export type DataGrid = {
  kind: "json" | "sheet" | "table";
  rows: DataCell[][];
  /** Of a workbook alone. */
  sheet?: { isHidden: boolean; name: string };
};

type DocumentBytes = {
  bytes: Uint8Array;
  charset?: string | null;
  contentType: string;
  /**
   * Somebody checks every row before it counts. So a table that only the layout of a PDF shows is one too, and
   * so is a single column.
   */
  isChecked?: boolean;
};

const MAX_GRIDS = 12;
const MAX_ROWS = 5000;
const MAX_COLUMNS = 60;
const MAX_JSON_DEPTH = 4;
const MAX_NESTED_TEXT = 200;

const OFFICE_TABLE_TYPES: Readonly<Record<string, SupportedFileType>> = {
  ...DATA_OFFICE_TYPES,
  [DOCX_CONTENT_TYPE]: "docx",
  [PDF_CONTENT_TYPE]: "pdf",
  [PPTX_CONTENT_TYPE]: "pptx",
  "text/html": "html",
};

function toCellText(text: string | undefined): string {
  return (text ?? "").replaceAll(/\s+/gu, " ").trim();
}

function hasShape(grid: DataGrid): boolean {
  return grid.rows.length >= 2 && grid.rows.some((row) => row.length >= 2);
}

function textCell(printed: string): DataCell {
  return { covered: false, machine: null, merged: false, printed };
}

function toJsonCell(value: unknown): DataCell {
  if (typeof value === "number" && Number.isFinite(value)) {
    return { covered: false, machine: value, merged: false, printed: String(value) };
  }

  if (typeof value === "string") {
    return textCell(toCellText(value));
  }

  if (typeof value === "boolean") {
    return textCell(String(value));
  }

  return textCell(
    value === null || value === undefined ? "" : JSON.stringify(value).slice(0, MAX_NESTED_TEXT),
  );
}

function flattenRecord(record: Record<string, unknown>): [string, unknown][] {
  return Object.entries(record).flatMap(([key, value]): [string, unknown][] =>
    isJsonObject(value)
      ? Object.entries(value).map(([inner, innerValue]) => [`${key}.${inner}`, innerValue])
      : [[key, value]],
  );
}

function recordsToGrid(records: readonly Record<string, unknown>[]): DataGrid {
  const flat = records.slice(0, MAX_ROWS).map((record) => new Map(flattenRecord(record)));
  const columns = [...new Set(flat.flatMap((record) => [...record.keys()]))].slice(0, MAX_COLUMNS);

  return {
    kind: "json",
    rows: [
      columns.map((column) => textCell(column)),
      ...flat.map((record) => columns.map((column) => toJsonCell(record.get(column)))),
    ],
  };
}

function rowsToGrid(rows: readonly unknown[][]): DataGrid {
  return {
    kind: "json",
    rows: rows
      .slice(0, MAX_ROWS)
      .map((row) => row.slice(0, MAX_COLUMNS).map((value) => toJsonCell(value))),
  };
}

function isRecordArray(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.length >= 2 && value.every((item) => isJsonObject(item));
}

function isRowArray(value: unknown): value is unknown[][] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    value.every(
      (row) =>
        Array.isArray(row) && row.every((cell) => !isJsonObject(cell) && !Array.isArray(cell)),
    )
  );
}

function findJsonGrids(value: unknown, depth = 0): DataGrid[] {
  if (depth > MAX_JSON_DEPTH) {
    return [];
  }

  if (isRecordArray(value)) {
    return [recordsToGrid(value)];
  }

  if (isRowArray(value)) {
    return [rowsToGrid(value)];
  }

  if (Array.isArray(value)) {
    return value.flatMap((child) => findJsonGrids(child, depth + 1));
  }

  const children = isJsonObject(value) ? Object.values(value) : [];

  return children.flatMap((child) => findJsonGrids(child, depth + 1));
}

function readJsonGrids(document: DocumentBytes): DataGrid[] {
  const text = decodePage({ bytes: document.bytes, charset: document.charset, isHtml: false });

  try {
    return findJsonGrids(JSON.parse(text));
    // oxlint-disable-next-line zoonk/no-silent-catch -- A file that isn't JSON holds no JSON grids.
  } catch {
    return [];
  }
}

type PlacedCell = { cell: DataCell; col: number; colSpan: number; row: number; rowSpan: number };

function readSpan(value: unknown): number {
  return typeof value === "number" && value > 1 ? Math.floor(value) : 1;
}

function readCellNumber(node: OfficeContentNode): number | null {
  const metadata = isJsonObject(node.metadata) ? node.metadata : {};
  const { shownText, value, valueType } = metadata;

  if (shownText !== undefined || valueType !== "number") {
    return null;
  }

  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : null;
}

function readCellText(node: OfficeContentNode): string {
  return node.text?.trim() || (node.children ?? []).map((child) => readCellText(child)).join(" ");
}

function readPrintedCell(node: OfficeContentNode): string {
  const metadata = isJsonObject(node.metadata) ? node.metadata : {};

  return toCellText(
    typeof metadata.shownText === "string" ? metadata.shownText : readCellText(node),
  );
}

/** Written as text it says 3/4 without saying of which country. */
function readCellDay(node: OfficeContentNode): { day?: string } {
  const metadata = isJsonObject(node.metadata) ? node.metadata : {};

  const day =
    metadata.valueType === "date" ? /^\d{4}-\d{2}-\d{2}/u.exec(node.text ?? "")?.[0] : null;

  return day ? { day } : {};
}

function readSheetFacts(node: OfficeContentNode): Pick<DataGrid, "sheet"> {
  const metadata = isJsonObject(node.metadata) ? node.metadata : {};

  return typeof metadata.sheetName === "string"
    ? { sheet: { isHidden: metadata.hidden === true, name: metadata.sheetName } }
    : {};
}

function placeCell({
  node,
  position,
}: {
  node: OfficeContentNode;
  position: { col: number; row: number };
}): PlacedCell {
  const metadata = isJsonObject(node.metadata) ? node.metadata : {};
  const rowSpan = readSpan(metadata.rowSpan);
  const colSpan = readSpan(metadata.colSpan);

  return {
    cell: {
      ...readCellDay(node),
      covered: false,
      machine: readCellNumber(node),
      merged: rowSpan > 1 || colSpan > 1,
      printed: readPrintedCell(node),
    },
    col: typeof metadata.col === "number" ? metadata.col : position.col,
    colSpan,
    row: typeof metadata.row === "number" ? metadata.row : position.row,
    rowSpan,
  };
}

function listPlacedCells(table: OfficeContentNode): PlacedCell[] {
  const rows = (table.children ?? []).filter((child) => child.type === "row");
  const placed: PlacedCell[] = [];
  const occupied = new Map<number, number>();

  for (const [rowIndex, row] of rows.slice(0, MAX_ROWS).entries()) {
    let col = 0;

    for (const node of (row.children ?? []).filter((child) => child.type === "cell")) {
      if (col >= MAX_COLUMNS) {
        break;
      }

      while ((occupied.get(col) ?? 0) > rowIndex) {
        col += 1;
      }

      const cell = placeCell({ node, position: { col, row: rowIndex } });

      for (
        let column = cell.col;
        column < Math.min(MAX_COLUMNS, cell.col + cell.colSpan);
        column += 1
      ) {
        occupied.set(column, cell.row + cell.rowSpan);
      }

      placed.push(cell);
      col = cell.col + cell.colSpan;
    }
  }

  return placed;
}

function placedToRows(placed: readonly PlacedCell[]): DataCell[][] {
  let height = 0;
  let width = 0;

  for (const cell of placed) {
    height = Math.min(MAX_ROWS, Math.max(height, cell.row + cell.rowSpan));
    width = Math.min(MAX_COLUMNS, Math.max(width, cell.col + cell.colSpan));
  }

  const rows = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => textCell("")),
  );

  for (const cell of placed) {
    for (let row = cell.row; row < Math.min(height, cell.row + cell.rowSpan); row += 1) {
      for (let col = cell.col; col < Math.min(width, cell.col + cell.colSpan); col += 1) {
        const line = rows[row];

        if (line) {
          line[col] = { ...cell.cell, covered: row !== cell.row || col !== cell.col };
        }
      }
    }
  }

  return rows;
}

function officeNodeToGrid(node: OfficeContentNode): DataGrid {
  return {
    ...readSheetFacts(node),
    kind: node.type === "sheet" ? "sheet" : "table",
    rows: placedToRows(listPlacedCells(node)),
  };
}

async function readOfficeGrids({
  bytes,
  fileType,
  isChecked,
}: {
  bytes: Uint8Array;
  fileType: SupportedFileType;
  isChecked: boolean;
}): Promise<DataGrid[]> {
  const tagged = fileType === "pdf" && !isChecked ? await listTaggedTables(bytes) : null;

  if (tagged && !tagged.some((page) => page.length > 0)) {
    return [];
  }

  const { OfficeWarningType, parseOffice } = await import("officeparser");

  const ast = await parseOffice(Buffer.from(bytes), {
    ...OFFICE_LIMITS,
    extractAttachments: false,
    fileType,
    ignoreComments: true,
  });

  if (
    !isChecked &&
    ast.warnings.some((warning) => warning.code === OfficeWarningType.PDF_STRUCT_TREE_UNRELIABLE)
  ) {
    return [];
  }

  // officeparser can also make tables from geometry on tagged pages. Require the page's table tags.
  const tables = tagged ? pickTaggedPdfTables(ast.content, tagged) : findTableNodes(ast.content);
  return tables.map((node) => officeNodeToGrid(node));
}

/**
 * The tables an artifact holds, cell by cell where it put them: CSV, JSON arrays of records or rows,
 * HTML and office tables, and a tagged PDF's tables. Text flattened from a page never makes a table,
 * so an artifact whose tables can't be read cell by cell has none.
 */
export async function readDataGrids(document: DocumentBytes): Promise<DataGrid[]> {
  const type = normalizeContentType(document.contentType);
  const fileType = OFFICE_TABLE_TYPES[type];

  if (isJsonDocumentType(type)) {
    return readJsonGrids(document)
      .filter((grid) => hasShape(grid))
      .slice(0, MAX_GRIDS);
  }

  if (!fileType) {
    return [];
  }

  const bytes =
    fileType === "html" || fileType === "csv"
      ? Buffer.from(
          decodePage({
            bytes: document.bytes,
            charset: document.charset,
            isHtml: fileType === "html",
          }),
        )
      : document.bytes;

  const { isChecked = false } = document;
  const grids = await readOfficeGrids({ bytes, fileType, isChecked });
  return grids.filter((grid) => isChecked || hasShape(grid)).slice(0, MAX_GRIDS);
}
