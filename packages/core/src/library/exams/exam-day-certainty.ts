import { isPassageExactlyInDocument } from "./passage-check";
import { normalizeText } from "./passage-text";

const PROVISIONAL = [
  /(?<!\p{L})(?:draft|anticipated|tentative|provisional|expected|unconfirmed|subject to change|not (?:yet )?confirmed|for consultation)(?!\p{L})/iu,
  /(?<!\p{L})(?:projetos?|projets?|proyectos?|minuta|entwurf|bozza|taslak|projekt|проект\p{L}*)(?!\p{L})/iu,
  /(?<!\p{L})(?:previst[ao]s?|provis[oó]ri[ao]s?|provisionales|provisoires?|prévisionnel\p{L}*|voraussichtlich\p{L}*|vorläufig\p{L}*|предварительн\p{L}*|provável|prováveis)(?!\p{L})/iu,
  /草案|暂定|暫定|仮日程|초안|잠정/u,
];

export function isProvisional(text: string): boolean {
  return PROVISIONAL.some((pattern) => pattern.test(text));
}

const CONFIRMED =
  /(?<!\p{L})(?:confirmed|final (?:dates|schedule|timetable)|official (?:dates|schedule|timetable)|confirmad[ao]s?|definitiv\p{L}*|confirmées?|bestätigt\p{L}*|утвержд\p{L}*)(?!\p{L})/iu;

const DAY_NUMBER = /(?<!\d)\d{1,2}(?!\d)/u;
const YEAR_RANGE = /\d{4}[-/]\d{2}(?![-\d])/gu;

const SECTION_NUMBER =
  /^\d+[.)] (?=.*\b(?:timetable|schedule|dates)\b)|\b(?:phase|section|part|fase|etapa|parte) \d+\b/gu;

const REVISION_DATE =
  /\b(?:as of|revised|updated|revision):? (?:on )?(?:\p{L}+\.? )?\d+(?:[./-]\d+)*/u;

function hasDayNumber(line: string): boolean {
  const label = line
    .replaceAll(YEAR_RANGE, "")
    .replaceAll(SECTION_NUMBER, "")
    .replace(REVISION_DATE, "");

  return DAY_NUMBER.test(label);
}

export function isProvisionalTitle(title: string | null): boolean {
  return Boolean(
    title && isProvisional(title) && !/\bconfirmed (?:and|&) | (?:and|&) confirmed\b/iu.test(title),
  );
}

/** A marker beside a date applies to that row alone. A heading governs the list, including
 * subheadings such as "Fall 2027" and tables that repeat a year on every line. */
function isProvisionalRow({
  lines,
  row,
  start,
}: {
  lines: readonly string[];
  row: string;
  start: number;
}): boolean {
  const provisional = isProvisional(row);

  if (provisional || CONFIRMED.test(row)) {
    return provisional;
  }

  const inTable = row.includes("|");

  for (let index = start - 1; index >= 0; index -= 1) {
    const line = normalizeText(lines[index] ?? "");

    if (!inTable && line.includes("|")) {
      return false;
    }

    const provisionalHeading = isProvisional(line);

    if ((provisionalHeading || CONFIRMED.test(line)) && !hasDayNumber(line)) {
      return provisionalHeading;
    }
  }

  return false;
}

/**
 * A stored table writes a row as "| Aplicação | 8/11 e 15/11/2026 |", which a quote may write with
 * spaces. Only the match ignores the marks: the date must still sit in one cell of the stored row.
 */
function withoutCellMarks(text: string): string {
  return text.replaceAll("|", " ");
}

/** The quote's parts as the document must hold them: a part may end with a period where its sentence goes on. */
function toQuotedParts(passage: string): string[] {
  return withoutCellMarks(passage)
    .split("…")
    .map((part) => part.trim().replace(/[.,;:]+$/u, ""))
    .filter((part) => part.length > 0);
}

/** A heading and the row under it, joined by "…", are the document's own words, in its order. */
export function isQuoted({ passage, text: stored }: { passage: string; text: string }): boolean {
  const text = withoutCellMarks(stored);

  const parts = toQuotedParts(passage);

  const document = normalizeText(text);

  const end = parts.reduce<number | null>((after, part) => {
    const at = after === null ? -1 : document.indexOf(normalizeText(part), after);
    return at < 0 ? null : at + 1;
  }, 0);

  return (
    parts.length > 0 &&
    end !== null &&
    parts.every((part) => isPassageExactlyInDocument({ passage: part, text }))
  );
}

function normalizeLine(line: string): string {
  return normalizeText(withoutCellMarks(line));
}

/**
 * Where the fewest lines from `start` that hold the quote end, or null when none do. Blank lines
 * change nothing a quote matches, so they're passed over without a check.
 */
function findSpanEnd({
  lines,
  normalized,
  start,
  target,
}: {
  lines: readonly string[];
  normalized: readonly string[];
  start: number;
  target: string;
}): number | null {
  const held: string[] = [];
  let middleLength = 0;

  for (let end = start; end < lines.length; end += 1) {
    const line = normalized[end] ?? "";

    if (line.length > 0) {
      held.push(lines[end] ?? "");

      if (normalizeLine(held.join("\n")).includes(target)) {
        return end;
      }

      // Lines between a span's first and last sit inside the quote, so a longer middle can't hold it.
      middleLength += end > start ? line.length + 1 : 0;

      if (middleLength > target.length) {
        return null;
      }
    }
  }

  return null;
}

/**
 * The fewest stored lines that hold the quote's line, however a PDF wraps or hyphenates it, with
 * their cell marks kept: never a row before it, whose date the quote could otherwise borrow.
 */
export function findStoredRows({ passage, text }: { passage: string; text: string }) {
  const target = normalizeText(toQuotedParts(passage).at(-1) ?? "");
  const lines = text.split("\n");
  const normalized = lines.map((line) => normalizeLine(line));

  return lines.flatMap((_, start) => {
    const end = normalized[start] ? findSpanEnd({ lines, normalized, start, target }) : null;

    const later =
      end !== null && end > start
        ? findSpanEnd({ lines, normalized, start: start + 1, target })
        : null;

    if (end === null || (later !== null && later <= end)) {
      return [];
    }

    const row = normalizeText(lines.slice(start, end + 1).join("\n"));
    return [{ provisional: isProvisionalRow({ lines, row, start }), row }];
  });
}
