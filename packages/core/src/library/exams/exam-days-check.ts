import { type ExamDaysFinding } from "@zoonk/ai/tasks/research/find-exam-days";
import { type ExamDate, type ExamEdition } from "./blueprint-contract";
import { isPassageExactlyInDocument } from "./passage-check";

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

/** A heading and the row under it, joined by "…", are each the document's own words. */
function isQuoted({ passage, text }: { passage: string; text: string }): boolean {
  const parts = passage
    .split("…")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  return (
    parts.length > 0 && parts.every((part) => isPassageExactlyInDocument({ passage: part, text }))
  );
}

function isDayStated({
  day,
  edition,
  status,
  text,
  today,
}: {
  day: FoundDays["dates"][number];
  edition: ExamEdition;
  status: FoundDays["status"];
  text: string;
  today: string;
}): boolean {
  const isThisEdition = status !== "lastSitting";

  return (
    isQuoted({ passage: day.passage, text }) &&
    statesYear({ passage: day.passage, year: day.date.slice(0, YEAR_LENGTH) }) &&
    (!isThisEdition ||
      edition.year === null ||
      statesYear({ passage: day.passage, year: edition.year })) &&
    (status !== "official" || day.date >= today) &&
    (status !== "lastSitting" || day.date < today)
  );
}

/**
 * The days the finding's document states, as the edition's cited days, or null when the document
 * has no text or any day isn't stated as found: last year's order can't pass as this year's.
 */
export function toStatedExamDays({
  edition,
  finding,
  now,
  sourceId,
  text,
}: {
  edition: ExamEdition;
  finding: FoundDays;
  now: Date;
  sourceId: string;
  text: string | null;
}): ExamDate[] | null {
  const today = toDay(now);

  if (
    !text ||
    !finding.dates.every((day) =>
      isDayStated({ day, edition, status: finding.status, text, today }),
    )
  ) {
    return null;
  }

  return finding.dates.map((day) => ({
    citation: { passage: day.passage, sourceId },
    date: day.date,
    kind: "exam",
    label: day.label,
    startTime: null,
  }));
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
