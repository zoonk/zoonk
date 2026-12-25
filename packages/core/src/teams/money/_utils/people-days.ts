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

/** One person alone is free, so that day adds nothing. */
export function countPersonDays({
  closed = [],
  days,
  stays,
}: {
  /** Days among them that nobody could get in. */
  closed?: readonly Days[];
  days: Days;
  stays: readonly Stay[];
}): number {
  return listDays(days)
    .filter((day) => !closed.some(({ from, to }) => from <= day && day <= to))
    .map((day) => countOn(day, stays))
    .filter((people) => people > 1)
    .reduce((sum, people) => sum + people, 0);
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
