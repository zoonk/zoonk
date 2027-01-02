import { normalizeString } from "@zoonk/utils/string";
import { type PageName, type Span, findNamesInDocument } from "./passage-check";
import { WORD_PATTERN } from "./passage-text";

const DIGIT = /\d/u;
const SENTENCE_END = /(?<!\d)[.!?](?=\s|$|\d)/u;
const CELL = "|";

/** A count, not a number inside a word such as "1º" or "Tarih-1". */
const COUNT_PATTERN = /(?<![\p{L}\d.,])\d+(?:[.,]\d+)*(?![\p{L}\d])/gu;
const LABEL_AFTER = /^[^\d,;.()|\n]*/u;
const LABEL_BEFORE = /[^\d,;.()|\n]*:?\s*$/u;

/** How far before a number its label may start, so a long line isn't searched for each number. */
const MAX_LABEL_LENGTH = 120;

export function lineAt({ page, position }: { page: string; position: number }): Span {
  const start = page.lastIndexOf("\n", position - 1) + 1;
  const next = page.indexOf("\n", position);
  return { end: next === -1 ? page.length : next, start };
}

function isRow(line: string): boolean {
  return line.includes(CELL);
}

function rowAt({ page, position }: { page: string; position: number }): string {
  const { end, start } = lineAt({ page, position });
  return page.slice(start, end);
}

/**
 * Two names the page writes in one sentence or table row with no number between them, such as "24
 * questões de Humanas, Natureza e Matemática", share whatever number counts them.
 */
function isJoined({
  first,
  page,
  second,
}: {
  first: PageName;
  page: string;
  second: PageName;
}): boolean {
  const gap = page.slice(first.nameEnd, second.start);

  const leavesRow =
    gap.includes("\n") &&
    (gap.includes(CELL) ||
      isRow(rowAt({ page, position: first.start })) ||
      isRow(rowAt({ page, position: second.start })));

  return !DIGIT.test(gap) && !SENTENCE_END.test(gap) && !leavesRow;
}

/** The other names that share the number of `names[index]`, the whole page read, not only a quote. */
export function listJoinedNames({
  index,
  names,
  page,
}: {
  index: number;
  names: readonly PageName[];
  page: string;
}): string[] {
  const joined: string[] = [];

  for (let at = index; at > 0; at -= 1) {
    const [first, second] = [names[at - 1], names[at]];

    if (!first || !second || !isJoined({ first, page, second })) {
      break;
    }

    joined.push(first.name);
  }

  for (let at = index; at < names.length - 1; at += 1) {
    const [first, second] = [names[at], names[at + 1]];

    if (!first || !second || !isJoined({ first, page, second })) {
      break;
    }

    joined.push(second.name);
  }

  return joined;
}

function countCells(text: string): number {
  return text.split(CELL).length;
}

function columnAt({ page, position }: { page: string; position: number }): number {
  const { start } = lineAt({ page, position });
  return countCells(page.slice(start, position)) - 1;
}

function cellAt({ column, line }: { column: number; line: string }): string {
  return line.split(CELL)[column]?.trim() ?? "";
}

function isNumberCell(cell: string): boolean {
  return /^\d+(?:[.,]\d+)*$/u.test(cell);
}

/** A Markdown table's line under its header, such as `| --- | :---: |`. */
function isSeparatorCell(cell: string): boolean {
  return /^:?-{3,}:?$/u.test(cell);
}

/** A cell's writing with its numbers blanked, so "7 questions" and "14 questions" read alike. */
function toCellShape(cell: string): string {
  return cell.replaceAll(/\d+(?:[.,]\d+)*/gu, "#");
}

/** Another row's data in the column: a number written the way the row's own cell writes one. */
function isDataLike({ cell, own }: { cell: string; own: string }): boolean {
  return /\d/u.test(own) && toCellShape(cell) === toCellShape(own);
}

/** The row above a table row that heads the column: the nearest one with a word in that column. */
function findHeaderRow({ page, position }: { page: string; position: number }): string | null {
  const { end, start } = lineAt({ page, position });
  const row = page.slice(start, end);
  const column = columnAt({ page, position });
  const own = cellAt({ column, line: row });

  const above = page
    .slice(0, Math.max(0, start - 1))
    .split("\n")
    .toReversed();

  const tableEnd = above.findIndex((line) => !isRow(line));
  const table = tableEnd === -1 ? above : above.slice(0, tableEnd);

  return (
    table.find((line) => {
      const cell = cellAt({ column, line });

      return (
        countCells(line) === countCells(row) &&
        cell.length > 0 &&
        !isNumberCell(cell) &&
        !isSeparatorCell(cell) &&
        !isDataLike({ cell, own })
      );
    }) ?? null
  );
}

export type NumberPlace = {
  /** What the page prints for what the number counts: its column's heading and the words beside it. */
  label: string;
  /**
   * In a table whose header names parts, the part the number's column names, or null when it names
   * none. Undefined otherwise: the number is in its entry's part.
   */
  part: string | null | undefined;
};

function findPartsIn({
  text,
  writings,
}: {
  text: string;
  writings: ReadonlyMap<string, string>;
}): string[] {
  const found = findNamesInDocument({ names: [...writings.keys()], text });
  return [...new Set([...found].flatMap((writing) => writings.get(writing) ?? []))];
}

/**
 * The words printed beside a number for what it counts: "4 questions", "Marks: 40". Words after it
 * that end in a colon ("Questions: 4 Points: 40") introduce the next number, so they aren't its.
 */
function findLabelBeside({ number, page }: { number: Span; page: string }): string {
  const after = LABEL_AFTER.exec(page.slice(number.end))?.[0] ?? "";

  if (after.trim().length > 0 && !after.trim().endsWith(":")) {
    return after;
  }

  const { start } = lineAt({ page, position: number.start });
  const from = Math.max(start, number.start - MAX_LABEL_LENGTH);
  return LABEL_BEFORE.exec(page.slice(from, number.start))?.[0] ?? "";
}

export function placeNumber({
  number,
  page,
  writings,
}: {
  number: Span;
  page: string;
  writings: ReadonlyMap<string, string>;
}): NumberPlace {
  const beside = findLabelBeside({ number, page });
  const isInRow = isRow(rowAt({ page, position: number.start }));
  const header = isInRow ? findHeaderRow({ page, position: number.start }) : null;

  if (!header) {
    return { label: beside, part: undefined };
  }

  const cell = cellAt({ column: columnAt({ page, position: number.start }), line: header });
  const named = findPartsIn({ text: header, writings });
  const [part] = findPartsIn({ text: cell, writings });

  return { label: `${cell} ${beside}`, part: named.length > 0 ? (part ?? null) : undefined };
}

/** Each count written in the span of the page, as `placeNumber` reads it. */
export function listCounts({
  page,
  span,
}: {
  page: string;
  span: Span;
}): (Span & { text: string })[] {
  return [...page.slice(span.start, span.end).matchAll(COUNT_PATTERN)].map((match) => ({
    end: span.start + match.index + match[0].length,
    start: span.start + match.index,
    text: match[0].replace(/[.,]0+$/u, ""),
  }));
}

function toWords(text: string): string[] {
  return normalizeString(text).match(WORD_PATTERN) ?? [];
}

/** The label the reading names is the one the page prints for the number. */
export function isLabeled({ label, place }: { label: string; place: NumberPlace }): boolean {
  const claimed = toWords(label);
  const printed = new Set(toWords(place.label));
  return claimed.length > 0 && claimed.every((word) => printed.has(word));
}
