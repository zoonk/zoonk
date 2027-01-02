import { addDays, daysBetween } from "@zoonk/utils/calendar-day";

type Stay = {
  from: Date;
  /** The last day, which counts. Null while they're still there. */
  to: Date | null;
};

/** Both count, as every day here: UTC midnights of the company's own calendar. None when `to` comes first. */
export type Days = { from: Date; to: Date };

function listDays({ from, to }: Days): Date[] {
  return Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, index) =>
    addDays(from, index),
  );
}

function countOn(day: Date, stays: readonly Stay[]): number {
  return stays.filter(({ from, to }) => from <= day && (to === null || day <= to)).length;
}

type Counted = {
  /** Days among them that nobody could get in. */
  closed?: readonly Days[];
  days: Days;
  stays: readonly Stay[];
};

/** One person alone is free, so that day adds nothing. */
function listPaidDays({ closed = [], days, stays }: Counted): Date[] {
  return listDays(days).filter(
    (day) => !closed.some(({ from, to }) => from <= day && day <= to) && countOn(day, stays) > 1,
  );
}

export function countPersonDays(counted: Counted): number {
  return listPaidDays(counted).reduce((sum, day) => sum + countOn(day, counted.stays), 0);
}

/** Open to them, and free, since one person was there alone. */
export function countFreeDays(counted: Counted): number {
  const isAlone = (day: Date) => countOn(day, counted.stays) === 1;

  const isClosed = (day: Date) =>
    (counted.closed ?? []).some(({ from, to }) => from <= day && day <= to);

  return listDays(counted.days).filter((day) => isAlone(day) && !isClosed(day)).length;
}

/** The same days by whose they are, in the order of `stays`. */
export function countDaysOfEach(counted: Counted): number[] {
  const paid = listPaidDays(counted);
  return counted.stays.map((stay) => paid.filter((day) => countOn(day, [stay]) > 0).length);
}

/** Both of its ends count. */
export const countDays = (days: Days): number => listDays(days).length;

/**
 * What each one's days come to, adding up to the cent to `toPeopleCents` of all of them: the cents that rounding
 * leaves go to whoever lost most of one.
 */
export function splitPeopleCents({
  days,
  month,
  personCents,
}: {
  days: readonly number[];
  month: Days;
  personCents: number;
}): number[] {
  const length = listDays(month).length;
  const shares = days.map((count) => Math.floor((count * personCents) / length));

  const left =
    toPeopleCents({ month, personCents, personDays: days.reduce((sum, count) => sum + count, 0) }) -
    shares.reduce((sum, cents) => sum + cents, 0);

  const lost = days
    .map((count, index) => ({ index, rest: (count * personCents) % length }))
    .toSorted((a, b) => b.rest - a.rest || a.index - b.index)
    .slice(0, left);

  const raised = new Set(lost.map(({ index }) => index));
  return shares.map((cents, index) => cents + (raised.has(index) ? 1 : 0));
}

/** In the price's cents, rounded once: somebody there all month costs exactly the price. */
export function toPeopleCents({
  month,
  personCents,
  personDays,
}: {
  /** The whole month, whatever part of it the plan had. */
  month: Days;
  personCents: number;
  personDays: number;
}): number {
  return Math.round((personDays * personCents) / listDays(month).length);
}
