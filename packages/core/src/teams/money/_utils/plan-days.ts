import "server-only";
import { type BrandPeriod } from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type Pause } from "../../../companies/money/card-pause";
import { type Plans } from "../../../contracts/read-plans";
import { type Days } from "./people-days";

type Period = Pick<BrandPeriod, "endsAt" | "startsAt" | "subscriptionId">;

type ToDay = (moment: Date) => Date;

/**
 * The days of a month that nobody could get in, from the one it closed on until the one before it opened again, in
 * whichever month that was.
 */
function getClosedDays(
  pauses: readonly Pause[],
  { month: { from, to }, now, toDay }: { month: Days; now: Date; toDay: ToDay },
): Days | null {
  const closed = pauses.flatMap(({ pausedAt, resumedAt }) =>
    pausedAt && pausedAt <= now
      ? [
          {
            from: latest(from, toDay(pausedAt)),
            to: resumedAt ? earliest(to, addDays(toDay(resumedAt), -1)) : to,
          },
        ]
      : [],
  );

  return closed.find((days) => days.from <= days.to) ?? null;
}

/** Closed days at either end are cut off, so what's left between two is all that has to be counted apart. */
function leaveOut(charged: Days, closed: Days | null): { charged: Days; closed: Days | null } {
  if (!closed) {
    return { charged, closed: null };
  }

  if (closed.to >= charged.to) {
    return { charged: { ...charged, to: addDays(closed.from, -1) }, closed: null };
  }

  return closed.from <= charged.from
    ? { charged: { ...charged, from: addDays(closed.to, 1) }, closed: null }
    : { charged, closed };
}

/**
 * A month and the days of it its plan is charged for. Every page, bill and payment counts from here, so each day
 * of a company is in one plan alone. Days a failed card closed aren't on any.
 * `isLast` is for a contract's: no other month comes after it.
 */
export function getChargedDays({
  now,
  period,
  plans: { cards, contracts },
  timeZone,
}: {
  now: Date;
  period: Period;
  plans: Plans;
  timeZone: string;
}): { charged: Days; closed: Days | null; isLast: boolean; month: Days } {
  const toDay = (date: Date) => getDateInTimeZone({ date, timeZone });
  const { subscriptionId } = period;
  const month = { from: toDay(period.startsAt), to: addDays(toDay(period.endsAt), -1) };
  const contract = contracts.find((one) => one.subscriptionId === subscriptionId);

  if (contract) {
    const { stopsOn } = contract;
    const isLast = stopsOn !== null && stopsOn <= month.to;
    return { charged: { ...month, to: isLast ? stopsOn : month.to }, closed: null, isLast, month };
  }

  // A card has the day it ended on, which may be past its last month, and one bought that day starts on the next.
  const card = cards.find(({ id }) => id === subscriptionId);
  const from = card?.startsOn ? latest(month.from, card.startsOn) : month.from;
  const to = card?.stopsOn ? earliest(month.to, card.stopsOn) : month.to;

  return {
    ...leaveOut(
      { from, to },
      getClosedDays(card?.brandPeriods ?? [], { month: { from, to }, now, toDay }),
    ),
    isLast: false,
    month,
  };
}
