import "server-only";
import { type BrandPeriod } from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isPausedAt } from "../../../companies/money/card-pause";
import { type Card } from "../../../contracts/card";
import { type Plans } from "../../../contracts/read-plans";
import { type Days } from "./people-days";

type Period = Pick<
  BrandPeriod,
  "endsAt" | "organizationId" | "pausedAt" | "resumedAt" | "startsAt" | "subscriptionId"
>;

type ToDay = (moment: Date) => Date;

/** The last day an earlier card was charged for. One that ended unpaid had closed before that. */
function getLastPaidDay({ brandPeriods, endedAt, stopsOn }: Card, toDay: ToDay): Date | null {
  const closed = brandPeriods.flatMap((month) =>
    month.pausedAt && endedAt && isPausedAt(month, endedAt)
      ? [addDays(toDay(month.pausedAt), -1)]
      : [],
  );

  return stopsOn && earliest(stopsOn, ...closed);
}

/** The days nobody could get in, from the one it closed on until the one before it opened again. */
function getClosedDays(
  { pausedAt, resumedAt }: Period,
  { now, to, toDay }: { now: Date; to: Date; toDay: ToDay },
): Days | null {
  if (!pausedAt || pausedAt > now) {
    return null;
  }

  const last = resumedAt ? addDays(toDay(resumedAt), -1) : to;
  const closed = { from: toDay(pausedAt), to: earliest(last, to) };
  return closed.from <= closed.to ? closed : null;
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
 * of a company is in one plan alone. A day a card already paid isn't on the next one's bill, and days a failed card
 * closed aren't on any.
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
  const { organizationId, subscriptionId } = period;
  const month = { from: toDay(period.startsAt), to: addDays(toDay(period.endsAt), -1) };
  const contract = contracts.find((one) => one.subscriptionId === subscriptionId);

  if (contract) {
    const { stopsOn } = contract;
    const isLast = stopsOn !== null && stopsOn <= month.to;
    return { charged: { ...month, to: isLast ? stopsOn : month.to }, closed: null, isLast, month };
  }

  const own = cards.filter(({ referenceId }) => referenceId === organizationId);
  const card = own.find(({ id }) => id === subscriptionId);
  const to = card?.stopsOn ? earliest(month.to, card.stopsOn) : month.to;

  // One bought the day another ended starts its days the day after.
  const paidByCards = own
    .slice(0, card ? own.indexOf(card) : 0)
    .map((earlier) => getLastPaidDay(earlier, toDay))
    .filter((day) => day !== null);

  const from = latest(month.from, ...paidByCards.map((day) => addDays(day, 1)));

  return {
    ...leaveOut({ from, to }, getClosedDays(period, { now, to, toDay })),
    isLast: false,
    month,
  };
}
