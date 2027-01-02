import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { CsvError } from "csv-parse";
import { parse } from "csv-parse/sync";
import { type OfficeContentNode } from "officeparser";
import { isZipArchive } from "../../library/sources/_utils/archive-members";
import { decodePage } from "../../library/sources/decode-page";
import { OFFICE_LIMITS } from "../../library/sources/parse-document";
import { readPdfRows } from "./pdf-rows";
import { readHeading } from "./read-heading";
import { repairText } from "./repair-text";

export type ListSheet = { name: string | null; rows: string[][] };

/** `closed` is an old or locked Excel file: only Excel opens it, and copying from it works. */
export type ReadList =
  | { sheets: ListSheet[]; status: "read" }
  | { status: "big" | "closed" | "empty" | "photo" | "unknown" };

const PDF_MARK = "%PDF";
const OLD_OFFICE_MARK = "d0cf11e0";
const MARK_BYTES = 4;
const MAX_COLUMNS = 80;
/** Four times the largest school we were asked to bring in one go. A few merged cells could claim more. */
const MAX_LIST_ROWS = 10_000;
const MAX_CELLS = 400_000;
/** No name, class or address is longer, and what reads them slows down on text without end. */
const MAX_CELL = 300;
const SNIFFED_LINES = 40;

const DELIMITERS = ["\t", ";", "|", ","] as const;

/** A word cut in two could be somebody else's address, so the last one goes when a cell is too long. */
function toCell(text: string, longest: number): string {
  return repairText(
    text.length > longest ? text.slice(0, longest).replace(/[^\s,;/|]*$/u, "") : text,
  );
}

class TooBigError extends Error {
  constructor() {
    super("The file says it holds more than one school could");
    this.name = "TooBigError";
  }
}

/** What one file may fill, however many sheets, tables and merged cells it says it has. */
function makeBudget(longest: number) {
  let cells = MAX_CELLS;
  let rows = MAX_LIST_ROWS;

  return {
    /** A cell with more letters than this is cut. */
    longest,
    spend: ({ cells: newCells = 0, rows: newRows = 0 }: { cells?: number; rows?: number }) => {
      cells -= newCells;
      rows -= newRows;

      if (cells < 0 || rows < 0) {
        throw new TooBigError();
      }
    },
  };
}

type Budget = ReturnType<typeof makeBudget>;

function readText(node: OfficeContentNode): string {
  const { children = [] } = node;
  const mark = children.some(({ type }) => type === "paragraph") ? "\n" : "";
  return node.text ?? children.map((child) => readText(child)).join(mark);
}

function readCell(node: OfficeContentNode, longest: number): string {
  const { numberFormat, shownText, valueType } = isJsonObject(node.metadata) ? node.metadata : {};
  const text = readText(node);

  // Excel keeps "00045" as 45 with a format, and a date's own text is already year, month, day.
  const isPadded =
    valueType === "number" &&
    typeof numberFormat === "string" &&
    /^0{2,}$/u.test(numberFormat) &&
    typeof shownText === "string";

  return toCell(isPadded ? shownText : text, longest);
}

type Place = { across: number; down: number; left: number; top: number };

/** A spreadsheet says where each cell is. A web page's cell takes the first place left free. */
function placeCell({
  cell,
  row,
  top,
}: {
  cell: OfficeContentNode;
  row: string[];
  top: number;
}): Place {
  const metadata = isJsonObject(cell.metadata) ? cell.metadata : {};

  const read = (key: string, usual: number) =>
    typeof metadata[key] === "number" ? metadata[key] : usual;

  const free = Array.from({ length: row.length + 1 }, (_, index) => index).find(
    (index) => row[index] === undefined,
  );

  return {
    across: read("colSpan", 1),
    down: read("rowSpan", 1),
    left: read("col", free ?? 0),
    top: read("row", top),
  };
}

/** Every place a merged cell covers gets its text, so a class merged down thirty rows is on each. */
function toRows(table: OfficeContentNode, budget: Budget): string[][] {
  const lines = (table.children ?? []).filter(({ type }) => type === "row");
  const rows: string[][] = [];

  for (const [index, line] of lines.entries()) {
    for (const cell of line.children ?? []) {
      const { across, down, left, top } = placeCell({
        cell,
        row: (rows[index] ??= []),
        top: index,
      });

      const text = readCell(cell, budget.longest);
      const bottom = top + down;

      budget.spend({
        cells: down * Math.min(MAX_COLUMNS, across),
        rows: Math.max(0, bottom - rows.length),
      });

      for (let row = top; row < bottom; row += 1) {
        const filled = rows[row] ?? [];
        rows[row] = filled;

        for (let column = left; column < Math.min(MAX_COLUMNS, left + across); column += 1) {
          filled[column] = text;
        }
      }
    }
  }

  return Array.from(rows, (row) => Array.from(row ?? [], (cell) => cell ?? ""));
}

function listTables(nodes: readonly OfficeContentNode[]): OfficeContentNode[] {
  return nodes.flatMap((node) =>
    node.type === "sheet" || node.type === "table" ? [node] : listTables(node.children ?? []),
  );
}

function toSheet(table: OfficeContentNode, budget: Budget): ListSheet[] {
  const { hidden, sheetName } = isJsonObject(table.metadata) ? table.metadata : {};

  return hidden
    ? []
    : [{ name: typeof sheetName === "string" ? sheetName : null, rows: toRows(table, budget) }];
}

/** Text around the tables is kept in its place, since the class is often written above its list. */
function toPageRows(nodes: readonly OfficeContentNode[], budget: Budget): string[][] {
  return nodes.flatMap((node) => {
    if (node.type === "table") {
      return toRows(node, budget);
    }

    return listTables(node.children ?? []).length > 0
      ? toPageRows(node.children ?? [], budget)
      : [[toCell(readText(node), budget.longest)]];
  });
}

type OpenedFile = { bytes: Uint8Array; longest: number };

async function readOffice({ bytes, longest }: OpenedFile): Promise<ListSheet[]> {
  const { parseOffice } = await import("officeparser");
  const budget = makeBudget(longest);

  const { content, type } = await parseOffice(Buffer.from(bytes), {
    ...OFFICE_LIMITS,
    extractAttachments: false,
    ignoreComments: true,
  });

  if (type === "pdf") {
    return content.map((page) => ({
      name: null,
      rows: listTables([page]).length > 0 ? toPageRows([page], budget) : readPdfRows([page]),
    }));
  }

  return content.some((node) => node.type === "sheet")
    ? listTables(content).flatMap((table) => toSheet(table, budget))
    : [{ name: null, rows: toPageRows(content, budget) }];
}

function hasHeading(line: string): boolean {
  return line.split(",").filter((cell) => readHeading(cell)).length >= 2;
}

/** "SILVA, Ana" on each line is one name with a comma in it, not two columns. */
function findDelimiter(lines: string[]): string | null {
  const sniffed = lines.slice(0, SNIFFED_LINES);

  const count = (mark: string) =>
    sniffed.reduce((sum, line) => sum + line.split(mark).length - 1, 0);

  const [best] = DELIMITERS.map((mark) => ({ count: count(mark), mark })).toSorted(
    (first, second) => second.count - first.count,
  );

  if (!best || best.count === 0) {
    return null;
  }

  const isInsideNames =
    best.mark === "," &&
    sniffed.every((line) => line.split(",").length <= 2) &&
    !sniffed.some((line) => hasHeading(line));

  return isInsideNames && lines.length > 1 ? null : best.mark;
}

function splitRows(text: string, delimiter: string): string[][] {
  try {
    return parse(text, {
      delimiter,
      relax_column_count: true,
      relax_quotes: true,
      skip_empty_lines: true,
    });
  } catch (error) {
    if (!(error instanceof CsvError)) {
      throw error;
    }

    return text.split(/\r?\n/u).map((line) => line.split(delimiter));
  }
}

/** A file of values, or what someone pasted from anywhere. */
export function readListText(text: string, longest = MAX_CELL): ReadList {
  const lines = text.split(/\r?\n/u).filter((line) => line.trim());
  const delimiter = findDelimiter(lines);
  const split = delimiter ? splitRows(text, delimiter) : lines.map((line) => [line]);
  const [only = []] = split;

  // Names typed one after the other: "Ana, Bruno, Carla".
  const isOneLine = split.length === 1 && delimiter !== "\t";
  const rows = isOneLine ? only.map((cell) => [cell]) : split;

  return finish([
    {
      name: null,
      rows: rows.map((row) => row.slice(0, MAX_COLUMNS).map((cell) => toCell(cell, longest))),
    },
  ]);
}

function finish(sheets: ListSheet[]): ReadList {
  if (sheets.reduce((sum, { rows }) => sum + rows.length, 0) > MAX_LIST_ROWS) {
    return { status: "big" };
  }

  const filled = sheets.filter(({ rows }) => rows.some((row) => row.some(Boolean)));
  return filled.length > 0 ? { sheets: filled, status: "read" } : { status: "empty" };
}

function toFailure(error: Error): ReadList {
  return { status: error instanceof TooBigError ? "big" : "unknown" };
}

function isPhoto({ bytes, type }: { bytes: Uint8Array; type: string }): boolean {
  const head = Buffer.from(bytes.subarray(0, 12)).toString("latin1");

  return (
    type.startsWith("image/") ||
    head.startsWith("ÿØÿ") ||
    head.startsWith("\u0089PNG") ||
    head.startsWith("GIF8") ||
    head.startsWith("RIFF") ||
    /^.{4}ftyp(?:heic|heix|mif1|avif)/su.test(head)
  );
}

/** The rows of any list a school has, as they are. Nothing here decides what they mean. */
export async function readList(
  file: { bytes: Uint8Array; type: string },
  /** Longer for a list of sentences, such as a curriculum's. */
  longest = MAX_CELL,
): Promise<ReadList> {
  const mark = Buffer.from(file.bytes.subarray(0, MARK_BYTES));
  const isPdf = mark.toString("latin1") === PDF_MARK;

  if (isPhoto(file)) {
    return { status: "photo" };
  }

  if (mark.toString("hex") === OLD_OFFICE_MARK) {
    return { status: "closed" };
  }

  if (isPdf || isZipArchive(file.bytes)) {
    const { data, error } = await safeAsync(() => readOffice({ bytes: file.bytes, longest }));

    if (error) {
      return toFailure(error);
    }

    const read = finish(data);
    return isPdf && read.status === "empty" ? { status: "photo" } : read;
  }

  const text = decodePage({ bytes: file.bytes, isHtml: false });

  if (text.includes("\u0000")) {
    return { status: "unknown" };
  }

  // Many school systems save a web page's table and name it .xls.
  if (/^\s*(?:<!doctype html|<html|<table|<meta|<style)/iu.test(text)) {
    const { data, error } = await safeAsync(() => readHtml({ bytes: file.bytes, longest }));
    return error ? toFailure(error) : finish(data);
  }

  return readListText(text, longest);
}

async function readHtml({ bytes, longest }: OpenedFile): Promise<ListSheet[]> {
  const { parseOffice } = await import("officeparser");
  const budget = makeBudget(longest);
  const page = Buffer.from(decodePage({ bytes, isHtml: true }));
  const { content } = await parseOffice(page, { ...OFFICE_LIMITS, fileType: "html" });
  return [{ name: null, rows: toPageRows(content, budget) }];
}
