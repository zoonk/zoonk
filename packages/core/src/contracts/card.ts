import { type Subscription } from "@zoonk/db";
import { addDays, earliest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type Pause, isPausedAt } from "../companies/money/card-pause";
import { type Contract } from "./contract";

export const CARD_COLUMNS = {
  cancelAt: true,
  cancelAtPeriodEnd: true,
  endedAt: true,
  id: true,
  periodEnd: true,
  periodStart: true,
  plan: true,
  referenceId: true,
  startedAt: true,
  status: true,
  stripeSubscriptionId: true,
} as const;

export type StoredCard = Pick<Subscription, keyof typeof CARD_COLUMNS> & {
  /** When a payment that failed closed it. */
  brandPeriods: Pause[];
};

/** A plan paid by card, at one moment. Days are the customer's own, as a contract's. */
export type Card = StoredCard & {
  /** Its days are over, or Stripe ended it. One that's over here and not in Stripe still has to be canceled. */
  isOver: boolean;
  /** Its last day by itself, whatever contract comes: when Stripe ended it, or when its owner canceled it for. */
  lastDay: Date | null;
  /** Null for one from before we kept it, which began before any contract. */
  startsOn: Date | null;
  /** Its last day. Null while nothing ends it, and before `startsOn` when it never had one. */
  stopsOn: Date | null;
};

type Days = { startsOn: Date; stopsOn: Date | null };

/** The day it ended on in Stripe, or the last of a month it finished or will. */
function findLastDay({ cancelAt, endedAt, periodEnd }: StoredCard, timeZone: string): Date | null {
  const toDay = (date: Date) => getDateInTimeZone({ date, timeZone });

  if (!endedAt) {
    return cancelAt && addDays(toDay(cancelAt), -1);
  }

  return periodEnd && endedAt >= periodEnd ? addDays(toDay(periodEnd), -1) : toDay(endedAt);
}

/**
 * A contract has its days whole, so a card is over the day before the first one that starts after it, and one paid
 * while a contract ran never has a day. It follows from the days alone: whether Stripe heard, and whether that
 * contract still runs, change nothing, so a card never comes back.
 */
function findTaken(startsOn: Date | null, contracts: readonly Days[]): Date | null {
  const isInside =
    startsOn !== null &&
    contracts.some(
      (contract) =>
        contract.startsOn <= startsOn &&
        (contract.stopsOn === null || startsOn <= contract.stopsOn),
    );

  if (isInside) {
    return addDays(startsOn, -1);
  }

  const later = contracts
    .filter((contract) => startsOn === null || contract.startsOn > startsOn)
    .map((contract) => contract.startsOn);

  return later.length > 0 ? addDays(earliest(...later), -1) : null;
}

/** Give it every contract of theirs, as `describeContracts` returns them. */
export function describeCards(
  cards: readonly StoredCard[],
  {
    contracts,
    now,
    timeZoneOf,
  }: {
    contracts: readonly Contract[];
    now: Date;
    timeZoneOf: (organizationId: string | null) => string;
  },
): Card[] {
  return cards.map((card) => {
    const { endedAt, referenceId, startedAt } = card;
    const timeZone = timeZoneOf(referenceId);
    const startsOn = startedAt && getDateInTimeZone({ date: startedAt, timeZone });

    const own = contracts.flatMap(({ organizationId, state, ...contract }) =>
      organizationId === referenceId && state === "agreed" && contract.startsOn
        ? [{ startsOn: contract.startsOn, stopsOn: contract.stopsOn }]
        : [],
    );

    const lastDay = findLastDay(card, timeZone);

    // One its owner canceled can still be kept, so it goes on until Stripe ends it.
    const ends = [endedAt ? lastDay : null, findTaken(startsOn, own)].filter((day) => day !== null);

    const stopsOn = ends.length > 0 ? earliest(...ends) : null;
    const today = getDateInTimeZone({ date: now, timeZone });

    return {
      ...card,
      isOver: endedAt !== null || (stopsOn !== null && stopsOn < today),
      lastDay,
      startsOn,
      stopsOn,
    };
  });
}

const LIVE = new Set(["active", "past_due", "trialing", "unpaid"]);

/** Somebody can get in with it. One that failed goes on until `pauseCard` closes it. */
export function isOpen({ brandPeriods, isOver, status }: Card, now: Date): boolean {
  return !isOver && LIVE.has(status ?? "") && !brandPeriods.some((month) => isPausedAt(month, now));
}

/** The one they pay for now, or that a payment that failed closed: what they can change, cancel or keep. */
export function findCard(cards: readonly Card[]): Card | null {
  return cards.findLast(({ isOver, status }) => !isOver && status !== "canceled") ?? null;
}
