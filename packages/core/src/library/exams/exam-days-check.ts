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
export function statesYear({ passage, year }: { passage: string; year: number | string }): boolean {
  return new RegExp(`(?<!\\d)${year}(?!\\d)`, "u").test(passage);
}

/** A heading and the row under it, joined by "…", are the document's own words, in its order. */
function isQuoted({ passage, text }: { passage: string; text: string }): boolean {
  const parts = passage
    .split("…")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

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

/** The quoted line itself states the day of the month, so a real line can't carry another day. */
function statesDay({ date, passage }: { date: string; passage: string }): boolean {
  const line = passage.split("…").at(-1) ?? "";
  const day = Number(date.slice("YYYY-MM-".length));
  return new RegExp(`(?<!\\d)0?${day}(?!\\d)`, "u").test(line);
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

/** A form with a number in it counts only where no digit runs into the number: "12月" isn't "2月". */
function statesForm({ form, line }: { form: string; line: string }): boolean {
  const after = /\d$/u.test(form) ? String.raw`(?!\d)` : "";
  return new RegExp(String.raw`(?<!\d)${RegExp.escape(form)}${after}`, "u").test(line);
}

/** The quoted line names the day's month, in words or in numbers ("10.06", "6/10", "6月", "6월"). */
function statesMonth({
  date,
  language,
  passage,
}: {
  date: string;
  language: string;
  passage: string;
}): boolean {
  const line = (passage.split("…").at(-1) ?? "").toLowerCase();
  const [, month = "", day = ""] = date.split("-");
  const numeric = [`${day}.${month}`, `${month}/${day}`, `${day}/${month}`, `${month}-${day}`];

  const short = [
    `${Number(day)}.${month}`,
    `${Number(month)}/${Number(day)}`,
    `${Number(day)}/${Number(month)}`,
    `${Number(month)}月`,
    `${Number(month)}월`,
  ];

  return (
    [...numeric, ...short].some((form) => statesForm({ form, line })) ||
    monthNames({ date, language }).some((name) => name.length >= 3 && line.includes(name))
  );
}

function isDayStated({
  day,
  edition,
  language,
  status,
  text,
}: {
  day: FoundDays["dates"][number];
  edition: ExamEdition;
  language: string;
  status: FoundDays["status"];
  text: string;
}): boolean {
  const isThisEdition = status !== "lastSitting";

  return (
    examDateSchema.shape.date.safeParse(day.date).success &&
    isQuoted({ passage: day.passage, text }) &&
    statesDay({ date: day.date, passage: day.passage }) &&
    statesMonth({ date: day.date, language, passage: day.passage }) &&
    statesYear({ passage: day.passage, year: day.date.slice(0, YEAR_LENGTH) }) &&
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

export type StatedExamDays = { days: ExamDate[]; status: FoundDays["status"] };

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
  edition: ExamEdition;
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

  return { days, status };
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
