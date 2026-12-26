import "server-only";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { parse } from "csv-parse/sync";
import { ListTooLongError, readWholeTables } from "../../../library/data-tables/whole-tables";
import { MAX_CELL, MAX_COLUMNS, MAX_ROWS } from "../_utils/list-contract";
import { readHeader } from "./column-words";
import { type Rows } from "./cut-header";

/** Named only when it came from a workbook. `isAside`: the lines around the tables of a document. */
export type Sheet = { isAside?: boolean; name: string | null; rows: Rows };

/** `isWhole`: a spreadsheet or a text, which has nothing we can't read. */
export type ReadSheets = { isWhole: boolean; sheets: Sheet[] };

const LIMITS = { cell: MAX_CELL, columns: MAX_COLUMNS, rows: MAX_ROWS };
const DELIMITERS = ["\t", ";", ",", "|"] as const;
const LINES_TO_COMPARE = 20;

function findDelimiter(text: string): string {
  const lines = text.split(/\r?\n/u).filter(Boolean).slice(0, LINES_TO_COMPARE);

  const [best] = DELIMITERS.map((delimiter) => ({
    count: lines.filter((line) => line.includes(delimiter)).length,
    delimiter,
  })).toSorted((a, b) => b.count - a.count);

  const isMost = best !== undefined && best.count > lines.length / 2;

  // Lines somebody typed say more of some people than of others: a name alone, then a name, an email and a team.
  const isSome =
    best !== undefined &&
    best.count > 0 &&
    lines
      .filter((line) => line.includes(best.delimiter))
      .every((line) => /[\s@]/u.test(line.split(best.delimiter)[0]?.trim() ?? ""));

  return isMost || isSome ? best.delimiter : "\n";
}

function parseText(text: string, delimiter: string): string[][] {
  return parse(text, {
    delimiter,
    relax_column_count: true,
    relax_quotes: true,
    skip_empty_lines: true,
    trim: true,
  });
}

const NAMES_IN_A_LINE = 3;

/** Pieces up to an address are one person: "Nina Park, nina@finch.example". After the last one, each is somebody. */
function joinByAddress(pieces: readonly string[]): string[] {
  const ends = pieces.flatMap((piece, index) => (piece.includes("@") ? [index + 1] : []));
  const people = ends.map((end, index) => pieces.slice(ends[index - 1] ?? 0, end).join(", "));
  return ends.length > 1 ? [...people, ...pieces.slice(ends.at(-1))] : people;
}

/** A day or a number among the pieces makes the line one row about somebody, not many people. */
function isOneRow(pieces: readonly string[]): boolean {
  return pieces.some((piece) => /\d/u.test(piece) && !piece.includes("@"));
}

function splitOneLine(text: string): string {
  const line = text.trim();

  if (line.includes("\n") || line.includes("\t")) {
    return text;
  }

  const pieces = line
    .split(/[,;]/u)
    .map((piece) => piece.trim())
    .filter(Boolean);

  const people = line.includes("@") ? joinByAddress(pieces) : pieces;
  const isMany = people.length >= (line.includes("@") ? 2 : NAMES_IN_A_LINE);
  return isMany && !isOneRow(pieces) ? people.join("\n") : text;
}

/** Its lines with something in them, all of them or none. */
function checkRows(rows: Rows): Rows {
  const filled = rows.filter((row) => row.some((cell) => cell.trim() !== ""));

  const isTooLong =
    filled.length > MAX_ROWS ||
    filled.some((row) => row.length > MAX_COLUMNS || row.some((cell) => cell.length > MAX_CELL));

  if (isTooLong) {
    throw new ListTooLongError("More than a list has");
  }

  return filled;
}

export async function readPastedRows(text: string): Promise<Rows> {
  const pasted = splitOneLine(text);
  const delimiter = findDelimiter(pasted);

  if (delimiter === "\n") {
    return checkRows(pasted.split(/\r?\n/u).map((line) => [line.trim()]));
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- Quotes that never close still leave lines to cut by hand.
  const { data } = await safeAsync(async () => parseText(pasted, delimiter));

  return checkRows(data ?? pasted.split(/\r?\n/u).map((line) => line.split(delimiter)));
}

const TEXT_TYPES: ReadonlySet<string> = new Set([
  "text/csv",
  "text/plain",
  "text/tab-separated-values",
]);

type ListFile = { bytes: Uint8Array; contentType: string };

/** The text of a PDF has no columns: what's left to tell them apart is an address, or a line that only names them. */
function cutColumns(line: string): string {
  const words = line.split(" ").filter(Boolean);

  if (words.length > 1 && words.every((word) => readHeader(word))) {
    return words.join("\t");
  }

  const at = words.findIndex((word) => word.includes("@"));

  return at === -1
    ? line
    : [words.slice(0, at), [words[at]], words.slice(at + 1)]
        .map((cell) => cell.join(" "))
        .join("\t")
        .trimEnd();
}

/** A list in Word is often lines with no table around them, or a few after it. */
async function readLines(lines: readonly string[]): Promise<Sheet[]> {
  const cut = lines.map((line) => (line.includes("\t") ? line : cutColumns(line)));
  const rows = await readPastedRows(cut.join("\n"));
  return rows.length > 0 ? [{ name: null, rows }] : [];
}

/** Every sheet somebody sees in a workbook, or every table of another file and what stands around them. */
async function readDocument(file: ListFile): Promise<ReadSheets> {
  const { lines, tables } = await readWholeTables(file, LIMITS);

  const seen = tables
    .filter(({ isHidden, rows }) => !isHidden && rows.length > 0)
    .map(({ name, rows }) => ({ name, rows }));

  const around = await readLines(lines);
  const isAside = seen.length > 0;

  return {
    isWhole: tables.some(({ name }) => name !== null),
    sheets: [...seen, ...around.map((sheet) => ({ ...sheet, ...(isAside && { isAside }) }))],
  };
}

/** Null for a file we couldn't open, or found nothing written in, such as a scan. It throws for one too long to read whole. */
export async function readFileRows(file: ListFile): Promise<ReadSheets | null> {
  if (TEXT_TYPES.has(file.contentType.split(";")[0] ?? "")) {
    const rows = await readPastedRows(decodeText(file.bytes));
    return { isWhole: true, sheets: [{ name: null, rows }] };
  }

  const { data, error } = await safeAsync(async () => readDocument(file));

  if (error instanceof ListTooLongError) {
    throw error;
  }

  if (error) {
    reportFailure("Somebody's list couldn't be opened", { error: withoutPayload(error) });
  }

  if (!data || data.sheets.length === 0) {
    return null;
  }

  if (data.sheets.reduce((sum, { rows }) => sum + rows.length, 0) > MAX_ROWS) {
    throw new ListTooLongError("More lines on its sheets than a list has");
  }

  return data;
}

const UTF16 = ["utf-16le", "utf-16be"] as const;
const BYTE_ORDER_MARK = "\uFEFF";

/** What Excel calls "Unicode Text" is UTF-16, and its first two bytes say which way round. */
function findUtf16(bytes: Uint8Array) {
  const start = bytes.subarray(0, 2);

  return UTF16.find(
    (encoding) => new TextDecoder(encoding, { ignoreBOM: true }).decode(start) === BYTE_ORDER_MARK,
  );
}

/** Spreadsheets still save CSV in the encoding of the computer they run on. */
function decodeText(bytes: Uint8Array): string {
  const utf16 = findUtf16(bytes);

  if (utf16) {
    return new TextDecoder(utf16).decode(bytes);
  }

  const utf8 = new TextDecoder("utf-8").decode(bytes);
  return utf8.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(bytes) : utf8;
}
