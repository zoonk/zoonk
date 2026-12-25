import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { parse } from "csv-parse/sync";
import { readDataGrids } from "../../../library/data-tables/data-grids";
import { type Rows } from "./match-columns";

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

  return best && best.count > lines.length / 2 ? best.delimiter : "\n";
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

/** The longest table of a file, since a workbook keeps notes and totals on sheets of their own. */
export async function readFileRows(file: {
  bytes: Uint8Array;
  contentType: string;
}): Promise<Rows> {
  if (TEXT_TYPES.has(file.contentType.split(";")[0] ?? "")) {
    return readPastedRows(decodeText(file.bytes));
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- A file we can't read has no rows, and the page says so.
  const { data: grids } = await safeAsync(() => readDataGrids(file));
  const [longest] = (grids ?? []).toSorted((a, b) => b.rows.length - a.rows.length);

  return (longest?.rows ?? [])
    .map((row) => row.map(({ covered, printed }) => (covered ? "" : printed)))
    .slice(0, MAX_ROWS);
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
