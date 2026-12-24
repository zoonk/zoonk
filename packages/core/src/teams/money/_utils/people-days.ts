import { MS_PER_DAY } from "@zoonk/utils/date";

type Stay = {
  from: Date;
  /** The last day, which counts. Null while they're still there. */
  to: Date | null;
};

type Month = { endsAt: Date; startsAt: Date };

function toDayNumber(moment: Date): number {
  return Math.floor(moment.getTime() / MS_PER_DAY);
}

/**
 * A month starts on the day it opens and ends the day before the next one opens, in UTC, so a renewal's
 * day is in one month alone.
 */
function listDays({ endsAt, startsAt }: Month): number[] {
  const first = toDayNumber(startsAt);
  return Array.from({ length: toDayNumber(endsAt) - first }, (_, index) => first + index);
}

function countOn(day: number, stays: readonly Stay[]): number {
  return stays.filter(
    ({ from, to }) => toDayNumber(from) <= day && (to === null || day <= toDayNumber(to)),
  ).length;
}

/** The days of each person there, added up. One person alone is free, so that day adds nothing. */
export function countPersonDays({
  month,
  stays,
  until = month.endsAt,
}: {
  month: Month;
  stays: readonly Stay[];
  /** When the plan ended before its month did. That day counts. */
  until?: Date;
}): number {
  return listDays(month)
    .filter((day) => day <= toDayNumber(until))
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
  month: Month;
  personCents: number;
  personDays: number;
}): number {
  return Math.round((personDays * personCents) / listDays(month).length);
}
