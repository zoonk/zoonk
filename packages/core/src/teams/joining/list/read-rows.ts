import "server-only";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { parse } from "csv-parse/sync";
import { readDataGrids } from "../../../library/data-tables/data-grids";
import { parseDocument } from "../../../library/sources/parse-document";
import { PAGE_BREAK } from "../../../library/sources/source-contract";
import { readHeader } from "./column-words";
import { type Rows } from "./cut-header";

/** Named only when it came from a workbook. */
export type Sheet = { name: string | null; rows: Rows };

const MAX_ROWS = 6000;
const MAX_TEXT = 1_000_000;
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
const LONGEST_LINE = 50_000;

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

  if (line.length > LONGEST_LINE || line.includes("\n") || line.includes("\t")) {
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

export async function readPastedRows(text: string): Promise<Rows> {
  const pasted = splitOneLine(text.slice(0, MAX_TEXT));
  const delimiter = findDelimiter(pasted);

  if (delimiter === "\n") {
    return pasted
      .split(/\r?\n/u)
      .map((line) => [line.trim()])
      .slice(0, MAX_ROWS);
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- Quotes that never close still leave lines to cut by hand.
  const { data } = await safeAsync(async () => parseText(pasted, delimiter));

  return (data ?? pasted.split(/\r?\n/u).map((line) => line.split(delimiter))).slice(0, MAX_ROWS);
}

const TEXT_TYPES: ReadonlySet<string> = new Set([
  "text/csv",
  "text/plain",
  "text/tab-separated-values",
]);

function shareRows(sheets: readonly Sheet[]): Sheet[] {
  return sheets.map(({ name, rows }, index) => {
    const before = sheets.slice(0, index).reduce((sum, sheet) => sum + sheet.rows.length, 0);
    return { name, rows: rows.slice(0, Math.max(0, MAX_ROWS - before)) };
  });
}

type ListFile = { bytes: Uint8Array; contentType: string };

function hasWords({ rows }: Sheet): boolean {
  return rows.some((row) => row.some((cell) => cell.trim() !== ""));
}

/** Every sheet somebody sees in a workbook, or every table of another file. */
async function readTables(file: ListFile): Promise<Sheet[]> {
  // PDF.js takes the bytes it's given with it, and they may be read once more.
  const grids = await readDataGrids({
    ...file,
    bytes: Uint8Array.from(file.bytes),
    isChecked: true,
  });

  return grids
    .filter(({ sheet }) => !sheet?.isHidden)
    .map(({ rows, sheet }) => ({
      name: sheet?.name ?? null,
      rows: rows.map((row) =>
        row.map(({ covered, day, printed }) => (covered ? "" : (day ?? printed))),
      ),
    }))
    .filter((sheet) => hasWords(sheet));
}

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

/** A list in Word is often lines with no table around them. */
async function readLines(file: ListFile): Promise<Sheet[]> {
  const { text } = await parseDocument({
    ...file,
    bytes: Uint8Array.from(file.bytes),
    topic: "data",
  });

  const cut = (text ?? "")
    .split(new RegExp(`[${PAGE_BREAK}\n]`, "u"))
    .map((line) => (line.includes("\t") ? line : cutColumns(line)));

  const lines = { name: null, rows: await readPastedRows(cut.join("\n")) };
  return hasWords(lines) ? [lines] : [];
}

/** Null for a file we couldn't open, or found nothing written in, such as a scan. */
export async function readFileRows(file: ListFile): Promise<Sheet[] | null> {
  if (TEXT_TYPES.has(file.contentType.split(";")[0] ?? "")) {
    return [{ name: null, rows: await readPastedRows(decodeText(file.bytes)) }];
  }

  const { data: sheets, error } = await safeAsync(async () => {
    const tables = await readTables(file);
    return tables.length > 0 ? tables : readLines(file);
  });

  if (error) {
    reportFailure("Somebody's list couldn't be opened", { error: withoutPayload(error) });
  }

  return sheets?.length ? shareRows(sheets) : null;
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
