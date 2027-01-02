import { toIsoDay } from "@zoonk/utils/calendar-day";
import { normalizeHeader } from "../../joining/list/column-words";
import { type DateOrder, readDate } from "../../joining/list/read-date";
import { findMonth, hasMonth, readPrintedDay } from "../_utils/printed-day";
import { NOT_TAKEN_WORDS, TAKEN_WORDS } from "./cell-words";
import { PAST_WORDS } from "./past-words";

export type PastCell = {
  doneOn: string | null;
  /** Somebody took it, whether or not the day is there. */
  isTaken: boolean;
  validUntil: string | null;
};

const TICK = /^[✓✔☑✅○◯●⦿√]/u;
const CROSS = /^[✗✘❌×✖☒]/u;
const DASHES = /^[-–—./?]*$/u;
const NUMBERED = /(?<!\d)\d{1,4}\s?[-/.年년]\s?\d{1,2}\s?[-/.月월]\s?\d{1,4}(?!\d)/u;
/** "4-Mar-25": a year of two digits is one only right after its month. */
const WORDED =
  /(?<!\d)\d{1,2}(?:st|nd|rd|th|º|\.)?[\s\-/.]*(?:de |of )?\p{L}{3,}\.?[\s\-/.,']*(?:de |of )?(?:\d{4}|\d{2})(?!\d)/iu;

const SHORT_YEAR = /(?<!\d)(?<year>\d{2})$/u;
const MONTH_FIRST = /\p{L}{3,}\.?\s\d{1,2}(?:st|nd|rd|th)?,?\s\d{4}(?!\d)/iu;
const MONTH = /(?<!\d)(?<month>\d{1,2})\s?[-/.]\s?(?<year>\d{4}|\d{2})(?!\d)/u;
/** "2027-06", "2027年6月" */
const YEAR_THEN_MONTH = /(?<!\d)(?<year>\d{4})\s?[-/.年년]\s?(?<month>\d{1,2})(?!\d)/u;
/** "June 2027", and not "June 27", which may be a day. */
const ONLY_A_YEAR = /^\D*(?<year>\d{4})\D*$/u;
const THIS_CENTURY = 2000;
const CENTURY = 100;
const MONTHS = 12;

const TAKEN: ReadonlySet<string> = new Set(TAKEN_WORDS.map((word) => normalizeHeader(word)));

const NOT_TAKEN: ReadonlySet<string> = new Set(
  NOT_TAKEN_WORDS.map((word) => normalizeHeader(word)),
);

const UNTIL: ReadonlySet<string> = new Set([
  "exp",
  "val",
  "venc",
  ...PAST_WORDS.validUntil.map((word) => normalizeHeader(word)),
]);

const LONGEST = 3;
/** "4/3" or "03/2025". A dot would make a day of an hour and a half. */
const PART_OF_A_DAY = /^\d{1,2}[-/]\d{1,4}$/u;

/** "March 4" says it was taken, and not on which day of which year. */
function isPartOfDay(cell: string): boolean {
  const words = cell.split(/\s+/u);

  return (
    PART_OF_A_DAY.test(cell) || (words.length <= LONGEST && /\d/u.test(cell) && hasMonth(cell))
  );
}

function startsWithAny(words: readonly string[], known: ReadonlySet<string>): boolean {
  return Array.from({ length: LONGEST }, (_, index) => words.slice(0, index + 1).join(" ")).some(
    (start) => known.has(start),
  );
}

type WrittenDay = { day: string | null; written: string };

/** `written` is the day as somebody wrote it, also when no calendar has it. */
export function cutDay(text: string, order: DateOrder): WrittenDay | null {
  const plain = text.normalize("NFKC");
  const [numbered] = NUMBERED.exec(plain) ?? [];

  if (numbered) {
    const day = readDate((numbered.match(/\d+/gu) ?? []).join("/"), order);
    return { day, written: numbered };
  }

  const [worded] = WORDED.exec(plain) ?? MONTH_FIRST.exec(plain) ?? [];

  return worded
    ? {
        day: readPrintedDay(
          worded.replace(SHORT_YEAR, (year) => String(THIS_CENTURY + Number(year))),
          order,
        ),
        written: worded,
      }
    : null;
}

/** The one day in what somebody wrote, with whatever they wrote around it: "3/5/25 (late)". */
export function findDay(text: string, order: DateOrder): string | null {
  return cutDay(text, order)?.day ?? null;
}

/** A card good until June 2026 is good to its last day. */
function findMonthEnd(text: string): string | null {
  const plain = text.normalize("NFKC");
  const worded = ONLY_A_YEAR.exec(plain)?.groups;

  const { month, year } = worded
    ? { month: findMonth(plain), year: worded.year }
    : ((YEAR_THEN_MONTH.exec(plain) ?? MONTH.exec(plain))?.groups ?? {});

  const [monthNumber, yearNumber] = [Number(month), Number(year)];

  if (!month || !year || monthNumber < 1 || monthNumber > MONTHS) {
    return null;
  }

  const fullYear = yearNumber < CENTURY ? THIS_CENTURY + yearNumber : yearNumber;
  return toIsoDay(new Date(Date.UTC(fullYear, monthNumber, 0)));
}

/** A whole date no calendar has, such as February 30, is no day, and never a month of another year. */
export function readEnd(text: string, order: DateOrder): string | null {
  const written = cutDay(text, order);
  return written ? written.day : findMonthEnd(text);
}

/** Null when it says nothing we understand, such as a note. `isTaken` is false for "no", "pending" or a dash. */
export function readPastCell(text: string, order: DateOrder): PastCell | null {
  const cell = text.trim();
  const words = normalizeHeader(cell).split(" ");
  const nothing = { doneOn: null, isTaken: false, validUntil: null };

  if (DASHES.test(cell) || CROSS.test(cell) || startsWithAny(words, NOT_TAKEN)) {
    return nothing;
  }

  if (startsWithAny(words, UNTIL)) {
    const validUntil = readEnd(cell, order);
    return validUntil ? { ...nothing, isTaken: true, validUntil } : null;
  }

  const doneOn = findDay(cell, order);

  return doneOn || TICK.test(cell) || TAKEN.has(words[0] ?? "") || isPartOfDay(cell)
    ? { doneOn, isTaken: true, validUntil: null }
    : null;
}
