import { type ExamDaysFinding } from "@zoonk/ai/tasks/research/find-exam-days";
import { toIsoDate } from "../../plans/path/plan-date";
import { type ExamDate, type ExamEdition, examDateSchema } from "./blueprint-contract";
import { findStoredRows, isProvisional, isProvisionalTitle, isQuoted } from "./exam-day-certainty";

type FoundDays = Exclude<ExamDaysFinding, { status: "unknown" }>;

const YEAR_LENGTH = 4;

/** The notice has no exam day ahead for learners to pace their study for. */
export function hasNoExamDayAhead({ edition, now }: { edition: ExamEdition; now: Date }): boolean {
  const today = toIsoDate(now);
  return !edition.dates.some((date) => date.kind === "exam" && date.date >= today);
}

/** The notice's own exam days are all behind, so the days ahead belong to a later sitting. */
export function isSittingOver({ edition, now }: { edition: ExamEdition; now: Date }): boolean {
  return edition.dates.some((date) => date.kind === "exam") && hasNoExamDayAhead({ edition, now });
}

/** The edition whose days to look for, or null for whichever comes next. */
export function getWantedYear(input: { edition: ExamEdition; now: Date }): number | null {
  return isSittingOver(input) ? null : input.edition.year;
}

/** The quote names the year, so it can't be another edition's line. */
function statesYear({ passage, year }: { passage: string; year: number | string }): boolean {
  return new RegExp(`(?<!\\d)${year}(?!\\d)`, "u").test(passage);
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

function checkDay({
  day,
  language,
  status,
  text,
  year,
}: {
  day: FoundDays["dates"][number];
  language: string;
  status: FoundDays["status"];
  text: string;
  year: number | null;
}) {
  const { date, passage } = day;

  if (
    !isQuoted({ passage, text }) ||
    !quotesExamDay({ date, language, passage }) ||
    (status !== "lastSitting" && year !== null && !statesYear({ passage, year }))
  ) {
    return null;
  }

  const rows = findStoredRows({ passage, text }).filter(({ row }) =>
    statesDate({ date, language, passage: row }),
  );

  if (rows.length === 0) {
    return null;
  }

  return { day, provisional: isProvisional(passage) || rows.some((row) => row.provisional) };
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
  finding,
  language,
  now,
  sourceId,
  text,
  year,
}: {
  finding: FoundDays;
  language: string;
  now: Date;
  sourceId: string;
  text: string | null;
  /** The edition the days must be for, when one is wanted (`getWantedYear`). */
  year: number | null;
}): StatedExamDays | null {
  const today = toIsoDate(now);
  const { status } = finding;
  const dates = finding.dates.filter((day) => isInItsTime({ date: day.date, status, today }));

  if (!text || dates.length === 0) {
    return null;
  }

  const checked = dates.map((day) => checkDay({ day, language, status, text, year }));

  if (checked.some((entry) => entry === null)) {
    return null;
  }

  const confirmed = checked.flatMap((entry) => (entry && !entry.provisional ? [entry.day] : []));

  const draft =
    status === "official" && (isProvisionalTitle(finding.source.title) || confirmed.length === 0);

  const accepted = status === "official" && !draft ? confirmed : dates;

  const days = accepted.map((day) => ({
    citation: { passage: day.passage, sourceId },
    date: day.date,
    kind: "exam" as const,
    label: day.label,
    startTime: null,
  }));

  return {
    days,
    oneDatePerCandidate: finding.oneDatePerCandidate,
    status: draft ? "draft" : status,
  };
}

function listDays(dates: readonly ExamDate[]): string {
  return dates
    .map((date) => date.date)
    .toSorted()
    .join(",");
}

export function hasSameDays(first: readonly ExamDate[], second: readonly ExamDate[]): boolean {
  return first.length > 0 && listDays(first) === listDays(second);
}

function basisYear(dates: readonly ExamDate[]): number | null {
  const first = dates.map((date) => date.date).toSorted()[0];
  return first ? Number(first.slice(0, YEAR_LENGTH)) : null;
}

/**
 * A basis moves only to a later year, so a run that misses this year's draft can't undo it. Final
 * days also correct the year's own, such as a sitting moved after the calendar came out.
 */
export function isNewerBasis({
  corrects = false,
  next,
  stored,
}: {
  corrects?: boolean;
  next: readonly ExamDate[];
  stored: readonly ExamDate[];
}): boolean {
  const storedYear = basisYear(stored);
  const nextYear = basisYear(next);

  if (nextYear === null || storedYear === null) {
    return nextYear !== null;
  }

  return (
    nextYear > storedYear || (corrects && nextYear === storedYear && !hasSameDays(next, stored))
  );
}

/** A notice can supply the same timetable as a later lookup. Keep its non-exam deadlines intact. */
export function separateProvisionalDays({
  documents,
  edition,
}: {
  documents: readonly { sourceId: string; text: string | null }[];
  edition: ExamEdition;
}): ExamEdition {
  const provisional = edition.dates.filter(({ citation, kind }) => {
    if (kind !== "exam") {
      return false;
    }

    const { passage, sourceId } = citation;
    const text = documents.find((doc) => doc.sourceId === sourceId)?.text;

    return (
      isProvisional(passage) ||
      (text &&
        isProvisional(text) &&
        findStoredRows({ passage, text }).some((row) => row.provisional))
    );
  });

  if (provisional.length === 0) {
    return edition;
  }

  const dates = edition.dates.filter((day) => !provisional.includes(day));
  return { ...edition, dates, expectedFrom: { dates: provisional } };
}
