import { addDays, daysBetween } from "@zoonk/utils/calendar-day";
import { fromIsoDate, toIsoDate } from "../../plans/path/plan-date";

const SITTING_GAP_DAYS = 14;

/** How many open sittings a learner is offered to pick from. */
export const SITTING_CHOICES = 3;

type DatedDay = { date: string; registrationClosed?: boolean };

/** A day placed in its sitting: the days that share `sitting` are one schedule, sat in one go. */
export type SittingDay = DatedDay & { sitting: number };

function isNear({ day, previous }: { day: DatedDay; previous: DatedDay | undefined }) {
  return (
    previous !== undefined &&
    daysBetween(fromIsoDate(previous.date), fromIsoDate(day.date)) <= SITTING_GAP_DAYS
  );
}

function addToRuns<Day extends DatedDay>(runs: Day[][], day: Day): Day[][] {
  const current = runs.at(-1) ?? [];

  return isNear({ day, previous: current.at(-1) })
    ? [...runs.slice(0, -1), [...current, day]]
    : [...runs, [day]];
}

function joinPhases<Day extends DatedDay>({
  runs,
  sittingDays,
}: {
  runs: Day[][];
  sittingDays: number;
}): Day[][] {
  const sittings: Day[][] = [];

  for (const run of runs) {
    const current = sittings.at(-1);

    if (current && current.length + run.length <= sittingDays) {
      current.push(...run);
    } else {
      sittings.push([...run]);
    }
  }

  return sittings;
}

/**
 * Days close together are one sitting, and so are the phases of one schedule however far apart:
 * a notice numbering its days 1 to `sittingDays` is sat in one go, from its first phase to its last.
 * An exam held whole on each of its dates, a candidate sitting one of them, keeps each date a sitting
 * of its own however close (the MCAT's test dates days apart), and so does one held months apart.
 */
export function assignSittings<Day extends DatedDay>({
  days,
  oneDatePerCandidate = false,
  sittingDays,
}: {
  days: readonly Day[];
  oneDatePerCandidate?: boolean;
  sittingDays: number;
}): (Day & { sitting: number })[] {
  const sorted = days.toSorted((first, second) => first.date.localeCompare(second.date));

  const runs = oneDatePerCandidate
    ? sorted.map((day) => [day])
    : sorted.reduce<Day[][]>((found, day) => addToRuns(found, day), []);

  return joinPhases({ runs, sittingDays }).flatMap((sitting, index) =>
    sitting.map((day) => ({ ...day, sitting: index })),
  );
}

export function groupSittings<Day extends SittingDay>(days: readonly Day[]): Day[][] {
  const sorted = days.toSorted((first, second) => first.date.localeCompare(second.date));
  return [...Map.groupBy(sorted, (day) => day.sitting).values()];
}

function pairDeadlines({
  deadlines,
  sittings,
}: {
  deadlines: readonly string[];
  sittings: readonly DatedDay[][];
}): Map<number, string> {
  const pairs = new Map<number, string>();

  for (const deadline of deadlines.toSorted()) {
    const index = sittings.findIndex(
      (sitting, place) => !pairs.has(place) && (sitting[0]?.date ?? "") > deadline,
    );

    if (index !== -1) {
      pairs.set(index, deadline);
    }
  }

  return pairs;
}

export function markRegistration<Day extends SittingDay>({
  days,
  deadlines,
  from,
}: {
  days: readonly Day[];
  deadlines: readonly string[];
  from: string;
}): (Day & { registrationClosed: boolean })[] {
  const sittings = groupSittings(days);
  const pairs = pairDeadlines({ deadlines, sittings });

  return sittings.flatMap((sitting, index) => {
    const deadline = pairs.get(index);
    const registrationClosed = deadline !== undefined && deadline < from;

    return sitting.map((day) => ({ ...day, registrationClosed }));
  });
}

export function hasSeveralSittings(days: readonly SittingDay[]): boolean {
  return groupSittings(days).length > 1;
}

function isOpenSitting(sitting: readonly DatedDay[]): boolean {
  return !sitting.some((day) => day.registrationClosed);
}

function getSittingsAhead<Day extends SittingDay>({
  days,
  from,
}: {
  days: readonly Day[];
  from: string;
}): Day[][] {
  return groupSittings(days).filter((sitting) => sitting.some((day) => day.date >= from));
}

export function listOpenSittings<Day extends SittingDay>({
  count,
  days,
  from,
}: {
  count: number;
  days: readonly Day[];
  from: string;
}): Day[] {
  return getSittingsAhead({ days, from })
    .filter((sitting) => isOpenSitting(sitting))
    .slice(0, count)
    .flatMap((sitting) => sitting.slice(0, 1));
}

const MONTH_LENGTH = "YYYY-MM".length;

function distanceInDays({ date, to }: { date: string; to: string }): number {
  return Math.abs(daysBetween(fromIsoDate(to), fromIsoDate(date)));
}

export function findLearnerSitting<Day extends SittingDay>({
  days,
  from,
  goalDate,
}: {
  days: readonly Day[];
  from: string;
  goalDate: string | null;
}): Day[] | null {
  const sittings = groupSittings(days);
  const ahead = getSittingsAhead({ days, from });

  if (sittings.length === 1) {
    return ahead[0] ?? null;
  }

  if (goalDate === null) {
    return ahead.find((sitting) => isOpenSitting(sitting)) ?? ahead[0] ?? null;
  }

  const month = goalDate.slice(0, MONTH_LENGTH);

  const nearest = ahead
    .filter((sitting) => sitting.some((day) => day.date.slice(0, MONTH_LENGTH) === month))
    .map((sitting) => ({
      distance: Math.min(...sitting.map((day) => distanceInDays({ date: day.date, to: goalDate }))),
      sitting,
    }))
    .toSorted((first, second) => first.distance - second.distance)
    .at(0);

  return nearest?.sitting ?? null;
}

export function findClosestSittings<Day extends SittingDay>({
  days,
  from,
  goalDate,
}: {
  days: readonly Day[];
  from: string;
  goalDate: string;
}): Day[] {
  const month = goalDate.slice(0, MONTH_LENGTH);

  const firstDays = getSittingsAhead({ days, from })
    .filter((sitting) => isOpenSitting(sitting))
    .flatMap((sitting) => sitting.slice(0, 1));

  const before = firstDays.findLast((day) => day.date.slice(0, MONTH_LENGTH) < month);
  const after = firstDays.find((day) => day.date.slice(0, MONTH_LENGTH) > month);

  return [before, after].filter((day) => day !== undefined);
}

export function isWithinSitting({ date, other }: { date: string; other: string }): boolean {
  return distanceInDays({ date, to: other }) <= SITTING_GAP_DAYS;
}

/** The sitting with a day nearest the date, ahead of it or behind. */
export function findNearestSitting<Day extends SittingDay>({
  date,
  days,
}: {
  date: string;
  days: readonly Day[];
}): Day[] | null {
  return (
    groupSittings(days)
      .map((sitting) => ({
        distance: Math.min(...sitting.map((day) => distanceInDays({ date: day.date, to: date }))),
        sitting,
      }))
      .toSorted((first, second) => first.distance - second.distance)
      .at(0)?.sitting ?? null
  );
}

export function moveSittingToDate<Day extends DatedDay>({
  date,
  sitting,
}: {
  date: string;
  sitting: readonly Day[];
}): Day[] | null {
  const [first] = sitting;

  if (!first) {
    return null;
  }

  const shift = daysBetween(fromIsoDate(first.date), fromIsoDate(date));

  if (Math.abs(shift) > SITTING_GAP_DAYS) {
    return null;
  }

  return sitting.map((day) => ({ ...day, date: toIsoDate(addDays(fromIsoDate(day.date), shift)) }));
}
