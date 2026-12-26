import "server-only";
import { type BrandPeriod } from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type Pauses, listPauses } from "../../../companies/money/card-pause";
import { type Card } from "../../../contracts/card";
import { type Plans } from "../../../contracts/read-plans";
import { type Days } from "./people-days";

type Period = Pick<BrandPeriod, "endsAt" | "startsAt" | "subscriptionId">;

type ToDay = (moment: Date) => Date;

/** The days of a month that nobody could get in, from each one it closed on until the one before it opened again. */
function listClosedDays(
  months: readonly Pauses[],
  { month: { from, to }, now, toDay }: { month: Days; now: Date; toDay: ToDay },
): Days[] {
  return months
    .flatMap((month) => listPauses(month))
    .filter((pause) => pause.from <= now)
    .map((pause) => ({
      from: latest(from, toDay(pause.from)),
      to: pause.to ? earliest(to, addDays(toDay(pause.to), -1)) : to,
    }))
    .filter((days) => days.from <= days.to)
    .toSorted((a, b) => Number(a.from) - Number(b.from));
}

/** Closed days at either end are cut off, so only what's left between two is counted apart. */
function leaveOut(charged: Days, closed: readonly Days[]): { charged: Days; closed: Days[] } {
  const first = closed.at(0);
  const last = closed.at(-1);

  if (last && last.to >= charged.to) {
    return leaveOut({ ...charged, to: addDays(last.from, -1) }, closed.slice(0, -1));
  }

  if (first && first.from <= charged.from) {
    return leaveOut({ ...charged, from: addDays(first.to, 1) }, closed.slice(1));
  }

  return { charged, closed: [...closed] };
}

/**
 * The moment the company closed, when that's what ended this plan: the first time since it began. It's written as
 * moments, in turn: closed, opened, closed.
 */
const findClosing = (closings: readonly Date[], began: Date | null): Date | null =>
  closings.find((moment, index) => index % 2 === 0 && (!began || moment > began)) ?? null;

/** Resuming a paused plan in Stripe begins another month at once, and the one before stops there. */
function findNextMonth(card: Card | undefined, { startsAt }: Period): Date | null {
  const later = (card?.brandPeriods ?? []).filter((month) => month.startsAt > startsAt);
  return later.length > 0 ? earliest(...later.map((month) => month.startsAt)) : null;
}

/**
 * A month and the days of it its plan is charged for. Every page, bill and payment counts from here, so each day
 * of a company is in one plan alone. Days a failed card closed aren't on any.
 * `isLast` is for a contract's: no other month comes after it. Whoever came once `closedAt` passed, as when somebody
 * opens the company again that day, was never on this plan.
 */
export function getChargedDays({
  closings,
  now,
  period,
  plans: { cards, contracts },
  timeZone,
}: {
  closings: readonly Date[];
  now: Date;
  period: Period;
  plans: Plans;
  timeZone: string;
}): { charged: Days; closed: Days[]; closedAt: Date | null; isLast: boolean; month: Days } {
  const toDay = (date: Date) => getDateInTimeZone({ date, timeZone });
  const { subscriptionId } = period;
  const month = { from: toDay(period.startsAt), to: addDays(toDay(period.endsAt), -1) };
  const contract = contracts.find((one) => one.subscriptionId === subscriptionId);

  if (contract) {
    const { closedAt, stopsOn } = contract;
    const isLast = stopsOn !== null && stopsOn <= month.to;

    return {
      charged: { ...month, to: isLast ? stopsOn : month.to },
      closed: [],
      closedAt,
      isLast,
      month,
    };
  }

  const card = cards.find(({ id }) => id === subscriptionId);
  // The week a failed payment gives can end after the plan did, and then nothing closed that day.
  const until = card?.endsAt ? earliest(card.endsAt, now) : now;
  // A card has the day it ended on, which may be past its last month, and one bought that day starts on the next.
  const from = card?.startsOn ? latest(month.from, card.startsOn) : month.from;
  const next = findNextMonth(card, period);

  const to = earliest(
    month.to,
    ...(card?.stopsOn ? [card.stopsOn] : []),
    ...(next ? [addDays(toDay(next), -1)] : []),
  );

  return {
    ...leaveOut(
      { from, to },
      listClosedDays(card?.brandPeriods ?? [], { month: { from, to }, now: until, toDay }),
    ),
    closedAt: findClosing(closings, card?.startedAt ?? null),
    isLast: false,
    month,
  };
}
