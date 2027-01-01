import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { type ExamDate, type ExamEdition } from "../../library/exams/blueprint-contract";
import { addDays, daysBetween, fromIsoDate, toIsoDate } from "../../plans/path/plan-date";
import { assignSittings, groupSittings, markRegistration } from "./exam-sittings";

export type EditionExamDay = ExamDate & { registrationClosed: boolean; sitting: number };

export type EditionExamDays = { days: EditionExamDay[]; estimated: boolean };

const NO_DAYS: EditionExamDays = { days: [], estimated: false };

const YEAR_LENGTH = 4;

function yearOf(isoDate: string): number {
  return Number(isoDate.slice(0, YEAR_LENGTH));
}

/** A time-less session sorts after every timed one, so a day starts at its first known time. */
function compareSessions(first: ExamDate, second: ExamDate): number {
  if (first.startTime === null || second.startTime === null) {
    return Number(first.startTime === null) - Number(second.startTime === null);
  }

  return first.startTime.localeCompare(second.startTime);
}

/** One day for each date, its sessions (a morning and an afternoon paper) as one, in sittings. */
export function toExamDays({
  dates,
  oneDatePerCandidate,
  sittingDays,
}: {
  dates: readonly ExamDate[];
  oneDatePerCandidate?: boolean;
  sittingDays: number;
}): (ExamDate & { sitting: number })[] {
  const sessions = Map.groupBy(
    dates.filter((date) => date.kind === "exam"),
    (date) => date.date,
  );

  const days = [...sessions.values()].flatMap((papers) => {
    const sorted = papers.toSorted(compareSessions);
    const [first] = sorted;

    return first ? [{ ...first, label: sorted.map((paper) => paper.label).join("; ") }] : [];
  });

  return assignSittings({ days, oneDatePerCandidate, sittingDays });
}

function getNoticeExamDays({
  edition,
  from,
  oneDatePerCandidate,
  sittingDays,
}: {
  edition: ExamEdition | null;
  from: string;
  oneDatePerCandidate: boolean;
  sittingDays: number;
}): EditionExamDay[] {
  const dates = edition?.dates ?? [];

  return markRegistration({
    days: toExamDays({ dates, oneDatePerCandidate, sittingDays }),
    deadlines: dates.filter((date) => date.kind === "registrationEnd").map((date) => date.date),
    from,
  });
}

function moveToMonth({ date, month, year }: { date: Date; month: number; year: number }): Date {
  const week = Math.ceil(date.getUTCDate() / DAYS_PER_WEEK);
  const monthStartWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const offset = (date.getUTCDay() - monthStartWeekday + DAYS_PER_WEEK) % DAYS_PER_WEEK;
  const day = 1 + offset + (week - 1) * DAYS_PER_WEEK;
  const moved = new Date(Date.UTC(year, month, day));

  return moved.getUTCMonth() === month ? moved : addDays(moved, -DAYS_PER_WEEK);
}

function moveToYear({ date, year }: { date: Date; year: number }): Date {
  return moveToMonth({ date, month: date.getUTCMonth(), year });
}

function moveIntoMonth<Day extends ExamDate>({
  days,
  month,
}: {
  days: Day[];
  month: number;
}): Day[] {
  const [first] = days;

  if (!first || days.some((day) => fromIsoDate(day.date).getUTCMonth() === month - 1)) {
    return days;
  }

  const start = fromIsoDate(first.date);
  const moved = moveToMonth({ date: start, month: month - 1, year: start.getUTCFullYear() });
  const shift = daysBetween(start, moved);

  return days.map((day) => ({ ...day, date: toIsoDate(addDays(fromIsoDate(day.date), shift)) }));
}

function moveSitting<Day extends ExamDate>({
  sitting,
  years,
}: {
  sitting: Day[];
  years: number;
}): Day[] {
  const [first] = sitting;

  if (!first) {
    return [];
  }

  const start = fromIsoDate(first.date);
  const movedStart = moveToYear({ date: start, year: start.getUTCFullYear() + years });

  return sitting.map((day) => ({
    ...day,
    date: toIsoDate(addDays(movedStart, daysBetween(start, fromIsoDate(day.date)))),
  }));
}

function estimateEdition({
  days,
  editionYear,
  years,
}: {
  days: (ExamDate & { sitting: number })[];
  editionYear: number;
  years: number;
}): EditionExamDay[] {
  const noticeYear = String(editionYear);
  const estimatedYear = String(editionYear + years);

  const moved = groupSittings(days)
    .flatMap((sitting) => moveSitting({ sitting, years }))
    .map((day) => ({
      ...day,
      label: day.label.replaceAll(noticeYear, estimatedYear),
      registrationClosed: false,
    }))
    .toSorted((first, second) => first.date.localeCompare(second.date));

  // Two test dates a week apart can land on one day when a month lacks a fifth weekday.
  return moved.filter((day, index) => moved.at(index - 1)?.date !== day.date || index === 0);
}

function estimateNextEdition({
  days,
  editionYear,
  from,
}: {
  days: (ExamDate & { sitting: number })[];
  editionYear: number;
  from: string;
}): EditionExamDays {
  const lastYear = yearOf(days.at(-1)?.date ?? from);
  const yearsAhead = Array.from({ length: yearOf(from) - lastYear + 2 }, (_, index) => index + 1);

  const next = yearsAhead
    .map((years) => estimateEdition({ days, editionYear, years }))
    .find((estimated) => estimated.some((day) => day.date >= from));

  return next ? { days: next, estimated: true } : NO_DAYS;
}

/** The days estimated from the looked-up basis alone, whatever the notice states. */
function getExpectedDays({
  basis,
  examYear,
  from,
  oneDatePerCandidate,
  sittingDays,
}: {
  basis: readonly ExamDate[];
  examYear: number | null;
  from: string;
  oneDatePerCandidate: boolean;
  sittingDays: number;
}): EditionExamDays {
  const days = toExamDays({ dates: basis, oneDatePerCandidate, sittingDays });

  const [first] = days;

  if (!first) {
    return NO_DAYS;
  }

  const basisYear = yearOf(first.date);

  if (examYear !== null) {
    return {
      days: estimateEdition({ days, editionYear: basisYear, years: examYear - basisYear }),
      estimated: true,
    };
  }

  return days.some((day) => day.date >= from)
    ? { days: estimateEdition({ days, editionYear: basisYear, years: 0 }), estimated: true }
    : estimateNextEdition({ days, editionYear: basisYear, from });
}

/** The days a basis projects for the year and month a learner named, as their plan took them. */
export function projectBasis({
  basis,
  examMonth,
  examYear,
  from,
  oneDatePerCandidate,
  sittingDays,
}: {
  basis: readonly ExamDate[];
  examMonth: number | null;
  examYear: number;
  from: string;
  oneDatePerCandidate: boolean;
  sittingDays: number;
}): ExamDate[] {
  const { days } = getExpectedDays({ basis, examYear, from, oneDatePerCandidate, sittingDays });
  return examMonth === null ? days : moveIntoMonth({ days, month: examMonth });
}

export function getExamEditionDays({
  edition,
  examMonth = null,
  examYear,
  from,
  registrationFrom = from,
  sittingDays,
}: {
  edition: ExamEdition | null;
  examMonth?: number | null;
  examYear: number | null;
  from: string;
  /** Registration stays open through its deadline, even when exam eligibility starts tomorrow. */
  registrationFrom?: string;
  /** What `countSittingDays` reads from the blueprint's structure. */
  sittingDays: number;
}): EditionExamDays {
  const found = getEditionDays({
    edition,
    examYear,
    from,
    oneDatePerCandidate: edition?.oneDatePerCandidate ?? false,
    registrationFrom,
    sittingDays,
  });

  return found.estimated && examMonth !== null && examYear !== null
    ? { days: moveIntoMonth({ days: found.days, month: examMonth }), estimated: true }
    : found;
}

function getEditionDays({
  edition,
  examYear,
  from,
  oneDatePerCandidate,
  registrationFrom,
  sittingDays,
}: {
  edition: ExamEdition | null;
  examYear: number | null;
  from: string;
  oneDatePerCandidate: boolean;
  registrationFrom: string;
  sittingDays: number;
}): EditionExamDays {
  const days = getNoticeExamDays({
    edition,
    from: registrationFrom,
    oneDatePerCandidate,
    sittingDays,
  });

  const basis = edition?.expectedFrom?.dates ?? [];
  const [first] = days;

  if (!first) {
    return getExpectedDays({ basis, examYear, from, oneDatePerCandidate, sittingDays });
  }

  const editionYear = edition?.year ?? yearOf(first.date);

  const isMeant =
    examYear === null
      ? days.some((day) => day.date >= from)
      : examYear === editionYear || days.some((day) => yearOf(day.date) === examYear);

  if (isMeant) {
    return { days, estimated: false };
  }

  // The organizer's calendar for later sittings says more than this notice's days a year on.
  if (hasLaterDays({ basis, days })) {
    return getExpectedDays({ basis, examYear, from, oneDatePerCandidate, sittingDays });
  }

  return examYear === null
    ? estimateNextEdition({ days, editionYear, from })
    : {
        days: estimateEdition({ days, editionYear, years: examYear - yearOf(first.date) }),
        estimated: true,
      };
}

function hasLaterDays({
  basis,
  days,
}: {
  basis: readonly ExamDate[];
  days: readonly ExamDate[];
}): boolean {
  return basis.some(({ date, kind }) => kind === "exam" && days.every((day) => day.date < date));
}

export function readExamYear(details: unknown): number | null {
  const year = isJsonObject(details) ? details.examYear : null;
  return typeof year === "number" && Number.isInteger(year) ? year : null;
}

const MONTHS_PER_YEAR = 12;

export function readExamMonth(details: unknown): number | null {
  const month = isJsonObject(details) ? details.examMonth : null;

  return typeof month === "number" &&
    Number.isInteger(month) &&
    month >= 1 &&
    month <= MONTHS_PER_YEAR
    ? month
    : null;
}

export function getNamedMonthStart({
  details,
  from,
}: {
  details: unknown;
  from: string;
}): string | null {
  const month = readExamMonth(details);
  const year = readExamYear(details);

  if (month === null || year === null) {
    return null;
  }

  const start = toIsoDate(new Date(Date.UTC(year, month - 1, 1)));
  return start > from ? start : null;
}
