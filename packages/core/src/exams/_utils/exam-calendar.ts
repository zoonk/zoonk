import { type ExamBlueprint, type Goal } from "@zoonk/db";
import { daysBetween } from "@zoonk/utils/calendar-day";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import {
  type ExamDate,
  type ExamEdition,
  examEditionSchema,
} from "../../library/exams/blueprint-contract";
import { fromIsoDate, toIsoDate } from "../../plans/path/plan-date";
import { isBookedExam } from "../../view-models/onboarding/onboarding-steps";
import { type ExamDay } from "../view/exam-view-contract";
import {
  getExamEditionDays,
  projectBasis,
  readBasisGrouping,
  toExamDays,
} from "./exam-edition-days";
import { countSittingDays } from "./exam-sitting-days";
import {
  findLearnerSitting,
  findNearestSitting,
  hasSeveralSittings,
  moveSittingToDate,
} from "./exam-sittings";
import { getNamedMonthStart, readExamMonth, readExamYear } from "./named-exam-time";

type ExamCalendar = {
  days: ExamDay[];
  estimated: boolean;
  namedMonth: boolean;
  /** The confirmed days that can make it the exam's eve, day or aftermath; never an estimate. */
  stageDays: ExamDay[];
  timeZone: string | null;
};

const YEAR_LENGTH = "YYYY".length;

function groupByYear(days: readonly ExamDate[]): ExamDate[][] {
  return [...Map.groupBy(days, (day) => day.date.slice(0, YEAR_LENGTH)).values()];
}

function toExamDay(day: ExamDay): ExamDay {
  return { date: day.date, label: day.label, startTime: day.startTime };
}

/**
 * Each basis a plan may have taken its date from: the current one, each it replaced, and the
 * notice's own days of an earlier year, which estimate the next edition until a basis is found.
 */
function listBases({ edition, examYear }: { edition: ExamEdition | null; examYear: number }): {
  current: ExamDate[];
  replaced: ExamDate[][];
} {
  const expectedFrom = edition?.expectedFrom;

  if (!expectedFrom) {
    return { current: [], replaced: [] };
  }

  // A notice's own days were never an estimate: only the later years worked out from them were.
  const noticeDays = [...(expectedFrom.notices ?? []), ...edition.dates].filter(
    (day) => day.kind === "exam" && Number(day.date.slice(0, YEAR_LENGTH)) < examYear,
  );

  return {
    current: expectedFrom.dates,
    replaced: [...groupByYear(expectedFrom.earlier ?? []), ...groupByYear(noticeDays)],
  };
}

/**
 * A date the plan took from a basis stays an estimate until the learner takes the official one,
 * also after a later basis moved the estimate; a day of the learner's own, however near, stays theirs.
 */
function isExpectedDate({
  details,
  edition,
  goalDate,
  sittingDays,
}: {
  details: unknown;
  edition: ExamEdition | null;
  goalDate: string;
  sittingDays: number;
}) {
  const { current, replaced } = projectBases({ details, edition, goalDate, sittingDays });
  return [current, ...replaced].some((days) => days.some((day) => day.date === goalDate));
}

function projectBases({
  details,
  edition,
  goalDate,
  sittingDays,
}: {
  details: unknown;
  edition: ExamEdition | null;
  goalDate: string;
  sittingDays: number;
}) {
  const examMonth = readExamYear(details) === null ? null : readExamMonth(details);
  const examYear = Number(goalDate.slice(0, YEAR_LENGTH));
  const { current, replaced } = listBases({ edition, examYear });
  const oneDatePerCandidate = readBasisGrouping(edition);

  const project = (basis: ExamDate[]) =>
    projectBasis({ basis, examMonth, examYear, from: goalDate, oneDatePerCandidate, sittingDays });

  return { current: project(current), replaced: replaced.map((basis) => project(basis)) };
}

/**
 * The plan took the date from a timetable with one sitting, since replaced: the learner never chose
 * that time of year over another, so the next sitting is theirs, not the one nearest the old date.
 */
export function isUnchosenEstimate({
  details,
  edition,
  goalDate,
  sittingDays,
}: {
  details: unknown;
  edition: ExamEdition | null;
  goalDate: string;
  sittingDays: number;
}): boolean {
  const { current, replaced } = projectBases({ details, edition, goalDate, sittingDays });
  const isOn = (days: readonly { date: string }[]) => days.some((day) => day.date === goalDate);

  return (
    readExamMonth(details) === null &&
    !isOn(current) &&
    replaced.some((days) => isOn(days) && !hasSeveralSittings(days))
  );
}

/** An organizer moves a sitting by weeks. One further from the estimate is another sitting. */
const MAX_MOVED_DAYS = 60;

/** The confirmed days of the sitting an estimate was for; none when only another sitting is out. */
function findOfficialSitting({
  edition,
  goalDate,
  sittingDays,
}: {
  edition: ExamEdition | null;
  goalDate: string;
  sittingDays: number;
}): ExamDay[] {
  const year = goalDate.slice(0, YEAR_LENGTH);
  const dates = (edition?.dates ?? []).filter((day) => day.date.startsWith(year));
  const oneDatePerCandidate = edition?.oneDatePerCandidate ?? false;
  const official = toExamDays({ dates, oneDatePerCandidate, sittingDays });

  const sitting = findNearestSitting({ date: goalDate, days: official }) ?? [];

  const isMoved = sitting.some(
    (day) => Math.abs(daysBetween(fromIsoDate(goalDate), fromIsoDate(day.date))) <= MAX_MOVED_DAYS,
  );

  return isMoved ? sitting.map((day) => toExamDay(day)) : [];
}

/**
 * Whether the exam-day moments start on the sitting: a confirmed one, or a date the learner moved
 * the estimated sitting to, which is theirs to sit while no basis projects it.
 */
function isSittingStaged({
  details,
  edition,
  goalDate,
  isEstimate,
  isOnFound,
  sittingDays,
}: {
  details: unknown;
  edition: ExamEdition | null;
  goalDate: string | null;
  isEstimate: boolean;
  isOnFound: boolean;
  sittingDays: number;
}): boolean {
  if (!isEstimate) {
    return true;
  }

  return (
    goalDate !== null && !isOnFound && !isExpectedDate({ details, edition, goalDate, sittingDays })
  );
}

/** A day the learner booked is theirs, whatever an older timetable projects for it. */
function isBookedDay(goal: Pick<Goal, "details" | "targetDate">): boolean {
  const details = isJsonObject(goal.details) ? goal.details : {};
  return goal.targetDate !== null && isBookedExam({ details, kind: "exam" });
}

type CalendarBlueprint = Pick<ExamBlueprint, "edition" | "ownerId" | "structure">;

function readTimetable(blueprint: CalendarBlueprint | null) {
  return {
    edition: examEditionSchema.safeParse(blueprint?.edition).data ?? null,
    sittingDays: countSittingDays(blueprint?.structure),
  };
}

export function getExamCalendar({
  blueprint,
  goal,
}: {
  blueprint: CalendarBlueprint | null;
  goal: Pick<Goal, "createdAt" | "details" | "targetDate" | "timezone">;
}): ExamCalendar {
  const { edition, sittingDays } = readTimetable(blueprint);
  const startedOn = toIsoDate(getGoalStartDate(goal));
  const goalDate = goal.targetDate ? toIsoDate(goal.targetDate) : null;

  const { days, estimated } = getExamEditionDays({
    edition,
    examMonth: readExamMonth(goal.details),
    examYear: readExamYear(goal.details),
    from: startedOn,
    goalDate,
    sittingDays,
  });

  const found = findLearnerSitting({ days, from: startedOn, goalDate }) ?? [];
  const isOnFound = goalDate === null || found.some((day) => day.date === goalDate);

  const sitting =
    estimated && !isOnFound && goalDate
      ? (moveSittingToDate({ date: goalDate, sitting: found }) ?? found)
      : found;

  const isPlanned = goalDate === null || sitting.some((day) => day.date === goalDate);
  const isEstimatedClassTest = estimated && Boolean(blueprint?.ownerId);

  const booked = isBookedDay(goal);

  if (sitting.length > 0 && isPlanned && !isEstimatedClassTest) {
    const planned = sitting.map((day) => toExamDay(day));
    const isEstimate = estimated && !booked;

    const isStaged = isSittingStaged({
      details: goal.details,
      edition,
      goalDate,
      isEstimate,
      isOnFound,
      sittingDays,
    });

    return {
      days: planned,
      estimated: isEstimate,
      namedMonth: false,
      stageDays: isStaged ? planned : [],
      timeZone: edition?.timeZone ?? null,
    };
  }

  return getGoalDayCalendar({
    booked,
    details: goal.details,
    edition,
    goalDate,
    sittingDays,
    startedOn,
  });
}

/** The goal's own date, when no sitting of the notice or its estimate holds it. */
function getGoalDayCalendar({
  booked,
  details,
  edition,
  goalDate,
  sittingDays,
  startedOn,
}: {
  booked: boolean;
  details: unknown;
  edition: ExamEdition | null;
  goalDate: string | null;
  sittingDays: number;
  startedOn: string;
}): ExamCalendar {
  if (!goalDate) {
    return { days: [], estimated: false, namedMonth: false, stageDays: [], timeZone: null };
  }

  const isNamedMonth = goalDate === getNamedMonthStart({ details, from: startedOn });

  const isExpected =
    !isNamedMonth && !booked && isExpectedDate({ details, edition, goalDate, sittingDays });

  return {
    days: [{ date: goalDate, label: null, startTime: null }],
    estimated: isNamedMonth || isExpected,
    namedMonth: isNamedMonth,
    stageDays: getGoalStageDays({ edition, goalDate, isExpected, isNamedMonth, sittingDays }),
    timeZone: null,
  };
}

function getGoalStageDays({
  edition,
  goalDate,
  isExpected,
  isNamedMonth,
  sittingDays,
}: {
  edition: ExamEdition | null;
  goalDate: string;
  isExpected: boolean;
  isNamedMonth: boolean;
  sittingDays: number;
}): ExamDay[] {
  if (isNamedMonth) {
    return [];
  }

  return isExpected
    ? findOfficialSitting({ edition, goalDate, sittingDays })
    : [{ date: goalDate, label: null, startTime: null }];
}

/**
 * `namedMonth` represents a whole month; display the month instead of its first day.
 * `earlierNotice`: the notice is an earlier edition's, since the learner's has none out yet.
 */
export type GoalDateKind = { earlierNotice: boolean; estimated: boolean; namedMonth: boolean };

/** Neither the notice's year nor any of its exam days is the learner's year or later. */
function isEarlierNotice({ edition, examYear }: { edition: ExamEdition | null; examYear: number }) {
  const years = [
    ...(edition?.year ? [edition.year] : []),
    ...(edition?.dates ?? [])
      .filter((day) => day.kind === "exam")
      .map((day) => Number(day.date.slice(0, YEAR_LENGTH))),
  ];

  return years.length > 0 && years.every((year) => year < examYear);
}

export function getGoalDateKind(input: Parameters<typeof getExamCalendar>[0]): GoalDateKind {
  const { blueprint, goal } = input;

  if (!goal.targetDate) {
    return { earlierNotice: false, estimated: false, namedMonth: false };
  }

  const goalDate = toIsoDate(goal.targetDate);
  const calendar = getExamCalendar(input);
  const isPlanned = calendar.days.some((day) => day.date === goalDate);
  const edition = examEditionSchema.safeParse(blueprint?.edition).data ?? null;
  const examYear = readExamYear(goal.details) ?? Number(goalDate.slice(0, YEAR_LENGTH));

  return {
    earlierNotice: isEarlierNotice({ edition, examYear }),
    estimated: calendar.estimated && isPlanned,
    namedMonth: calendar.namedMonth && isPlanned,
  };
}

/** The days as UTC-midnight labels, as learner-local dates are stored. */
export function toExamDates(calendar: ExamCalendar): Date[] {
  return calendar.days.map((day) => fromIsoDate(day.date));
}

/** The confirmed days, as `toExamDates` writes them, for what only the exam's real day may start. */
export function toStageDates(calendar: ExamCalendar): Date[] {
  return calendar.stageDays.map((day) => fromIsoDate(day.date));
}

function getGoalStartDate(goal: Pick<Goal, "createdAt" | "timezone">): Date {
  return getDateInTimeZone({ date: goal.createdAt, timeZone: getAnswerTimeZone({ goal }) });
}
