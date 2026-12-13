import { type ExamDaysFinding } from "@zoonk/ai/tasks/research/find-exam-days";
import { type ExamDate, type ExamEdition, examDateSchema } from "./blueprint-contract";
import { isPassageExactlyInDocument, normalizeText } from "./passage-check";

type FoundDays = Exclude<ExamDaysFinding, { status: "unknown" }>;

const YEAR_LENGTH = 4;

function toDay(date: Date): string {
  return date.toISOString().slice(0, "YYYY-MM-DD".length);
}

/** The notice has no exam day ahead for learners to pace their study for. */
export function hasNoExamDayAhead({ edition, now }: { edition: ExamEdition; now: Date }): boolean {
  const today = toDay(now);
  return !edition.dates.some((date) => date.kind === "exam" && date.date >= today);
}

/** The quote names the year, so it can't be another edition's line. */
function statesYear({ passage, year }: { passage: string; year: number | string }): boolean {
  return new RegExp(`(?<!\\d)${year}(?!\\d)`, "u").test(passage);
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
function isQuoted({ passage, text: stored }: { passage: string; text: string }): boolean {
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

const DRAFT_MARKS = [
  "draft",
  "проект",
  "proyecto",
  "projeto",
  "projet",
  "entwurf",
  "bozza",
  "minuta",
  "taslak",
  "projekt",
  "草案",
  "초안",
];

/** An order still out for comment isn't the edition's own days, whatever the finding calls it. */
function readStatus(finding: FoundDays): FoundDays["status"] {
  const words = [finding.source.title ?? "", ...finding.dates.map((day) => day.passage)]
    .join(" ")
    .toLowerCase();

  return finding.status === "official" && DRAFT_MARKS.some((mark) => words.includes(mark))
    ? "draft"
    : finding.status;
}

function monthNames({ date, language }: { date: string; language: string }): string[] {
  const at = new Date(`${date}T12:00:00.000Z`);

  const styles: Intl.DateTimeFormatOptions[] = [
    { day: "numeric", month: "long" },
    { day: "numeric", month: "short" },
    { month: "long" },
    { month: "short" },
  ];

  return [language, "en"].flatMap((locale) =>
    styles.flatMap((style) =>
      new Intl.DateTimeFormat(locale, { ...style, timeZone: "UTC" })
        .formatToParts(at)
        .filter((part) => part.type === "month")
        .map((part) => part.value.toLowerCase().replace(/\.$/u, "")),
    ),
  );
}

/** Words between a day and its month, never another number or a table's next cell. */
const WORDS = String.raw`[^\d|;]{0,12}`;

/** Other days of a range or list before or after this one ("10–12 июня", "June 10 and 11"). */
const OTHER_DAYS_BEFORE = String.raw`(?:(?<!\d)\d{1,2}(?!\d)[^\d|;]{1,6}){0,3}`;
const OTHER_DAYS_AFTER = String.raw`(?:[^\d|;]{1,6}\d{1,2}(?!\d)){0,3}`;

/** A year written right beside a date ("August 22, 2026", "2026年8月22日"), which must be its own. */
const YEAR_AFTER = /^[^\d|;]{0,4}(?<year>\d{4})(?!\d)/u;
const YEAR_BEFORE = /(?<!\d)(?<year>\d{4})[^\d|;]{0,3}$/u;

/** Slashed dates follow the order the document's language writes dates in: "10/06" or "6/10". */
function isMonthFirst(language: string): boolean {
  const first = new Intl.DateTimeFormat(language, { day: "numeric", month: "numeric" })
    .formatToParts(new Date("2027-06-10T12:00:00.000Z"))
    .find((part) => part.type === "day" || part.type === "month");

  return first?.type === "month";
}

function datePatterns({ date, language }: { date: string; language: string }): string[] {
  const [yyyy = "", mm = "", dd = ""] = date.split("-");
  const day = String.raw`(?<!\d)0?${Number(dd)}(?!\d)`;
  const month = String.raw`(?<!\d)0?${Number(mm)}(?!\d)`;
  const notInDate = String.raw`(?<!\d[-./])`;
  const slashed = isMonthFirst(language) ? `${month}/${day}` : `${day}/${month}`;

  const named = monthNames({ date, language }).flatMap((name) =>
    name.length >= 3
      ? [
          `${day}${OTHER_DAYS_AFTER}${WORDS}${RegExp.escape(name)}`,
          `${RegExp.escape(name)}${WORDS}${OTHER_DAYS_BEFORE}${day}`,
        ]
      : [],
  );

  return [
    String.raw`(?<!\d)${yyyy}[-./]${month}[-./]${day}`,
    String.raw`${notInDate}${day}[-.]${month}`,
    `${notInDate}${slashed}`,
    String.raw`${month}[月월]\s*${day}`,
    ...named,
  ];
}

/**
 * The quoted line states the day and its month together: in numbers, year first ("2027-06-10"),
 * else day first ("10.06", "10-6") or slashed in the language's order ("10/6", "6/10"), or "6月10日",
 * "6월 10일"; or as a day beside its month's name. A year written beside that date must be the
 * date's. So numbers from two cells of a row never make a date the document doesn't state.
 */
function statesDate({
  date,
  language,
  passage,
}: {
  date: string;
  language: string;
  passage: string;
}): boolean {
  const line = (passage.split("…").at(-1) ?? "").toLowerCase();
  const year = date.slice(0, YEAR_LENGTH);

  return datePatterns({ date, language }).some((pattern) =>
    [...line.matchAll(new RegExp(pattern, "gu"))].some(({ 0: found, index }) => {
      const beside =
        YEAR_AFTER.exec(line.slice(index + found.length))?.groups?.year ??
        YEAR_BEFORE.exec(line.slice(0, index))?.groups?.year;

      return beside === undefined || beside === year;
    }),
  );
}

/** The quote states this very day, month and year, whatever page it was taken from. */
export function quotesExamDay({
  date,
  language,
  passage,
}: {
  date: string;
  language: string;
  passage: string;
}): boolean {
  return (
    examDateSchema.shape.date.safeParse(date).success &&
    statesDate({ date, language, passage }) &&
    statesYear({ passage, year: date.slice(0, YEAR_LENGTH) })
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
function findStoredRows({ passage, text }: { passage: string; text: string }): string[] {
  const target = normalizeText(toQuotedParts(passage).at(-1) ?? "");
  const lines = text.split("\n");
  const normalized = lines.map((line) => normalizeLine(line));

  return lines.flatMap((_, start) => {
    const end = normalized[start] ? findSpanEnd({ lines, normalized, start, target }) : null;

    const later =
      end !== null && end > start
        ? findSpanEnd({ lines, normalized, start: start + 1, target })
        : null;

    return end === null || (later !== null && later <= end)
      ? []
      : [normalizeText(lines.slice(start, end + 1).join("\n"))];
  });
}

function isDayStated({
  day,
  edition,
  language,
  status,
  text,
}: {
  day: FoundDays["dates"][number];
  edition: Pick<ExamEdition, "year">;
  language: string;
  status: FoundDays["status"];
  text: string;
}): boolean {
  const isThisEdition = status !== "lastSitting";

  return (
    isQuoted({ passage: day.passage, text }) &&
    quotesExamDay({ date: day.date, language, passage: day.passage }) &&
    findStoredRows({ passage: day.passage, text }).some((row) =>
      statesDate({ date: day.date, language, passage: row }),
    ) &&
    (!isThisEdition ||
      edition.year === null ||
      statesYear({ passage: day.passage, year: edition.year }))
  );
}

/** The days a finding of that kind can hold: an order's days still ahead, a past sitting's past. */
function isInItsTime({
  date,
  status,
  today,
}: {
  date: string;
  status: FoundDays["status"];
  today: string;
}) {
  if (status === "official") {
    return date >= today;
  }

  return status === "draft" || date < today;
}

export type StatedExamDays = {
  days: ExamDate[];
  oneDatePerCandidate: boolean;
  status: FoundDays["status"];
};

/**
 * The days the finding's document states, as cited days of the kind they are, or null when the
 * document has no text or any day isn't stated as found: last year's order can't pass as this
 * year's, a draft can't pass as final, and a real line can't carry another day.
 */
export function toStatedExamDays({
  edition,
  finding,
  language,
  now,
  sourceId,
  text,
}: {
  edition: Pick<ExamEdition, "year">;
  finding: FoundDays;
  language: string;
  now: Date;
  sourceId: string;
  text: string | null;
}): StatedExamDays | null {
  const today = toDay(now);
  const status = readStatus(finding);
  const dates = finding.dates.filter((day) => isInItsTime({ date: day.date, status, today }));

  if (
    !text ||
    dates.length === 0 ||
    !dates.every((day) => isDayStated({ day, edition, language, status, text }))
  ) {
    return null;
  }

  const days = dates.map((day) => ({
    citation: { passage: day.passage, sourceId },
    date: day.date,
    kind: "exam" as const,
    label: day.label,
    startTime: null,
  }));

  return { days, oneDatePerCandidate: finding.oneDatePerCandidate, status };
}

function basisYear(dates: readonly ExamDate[]): number | null {
  const first = dates.map((date) => date.date).toSorted()[0];
  return first ? Number(first.slice(0, YEAR_LENGTH)) : null;
}

/** A basis moves only to a later year, so a run that misses this year's draft can't undo it. */
export function isNewerBasis({
  next,
  stored,
}: {
  next: readonly ExamDate[];
  stored: readonly ExamDate[];
}): boolean {
  const storedYear = basisYear(stored);
  const nextYear = basisYear(next);

  return nextYear !== null && (storedYear === null || nextYear > storedYear);
}
