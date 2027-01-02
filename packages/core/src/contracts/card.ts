import { type BrandPeriod, type Subscription } from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type Pauses, isPausedAt, listPauses } from "../companies/money/card-pause";
import { type Contract } from "./contract";
import { type Calendar, type Closing } from "./read-contracts";

export const CARD_COLUMNS = {
  cancelAt: true,
  cancelAtPeriodEnd: true,
  endedAt: true,
  id: true,
  pageOpenedAt: true,
  periodEnd: true,
  periodStart: true,
  plan: true,
  referenceId: true,
  startedAt: true,
  status: true,
  stripeSubscriptionId: true,
} as const;

export type StoredCard = Pick<Subscription, keyof typeof CARD_COLUMNS> & {
  brandPeriods: (Pauses & Pick<BrandPeriod, "startsAt">)[];
};

/** A plan paid by card, at one moment. Days are the customer's own, as a contract's. */
export type Card = StoredCard & {
  /** Its days are over, or the company closed. One that's over here and not in Stripe still has to be canceled. */
  isOver: boolean;
  /** The moment it ends, or ended, by itself or because the company closed. */
  endsAt: Date | null;
  /** Another plan took its days, or the company closed, before it ended by itself. */
  isTaken: boolean;
  /** Its last day whatever contract comes: the one Stripe ended it on, its owner canceled it for or the company closed. */
  lastDay: Date | null;
  /** Null for one from before we kept it, which began before any contract. */
  startsOn: Date | null;
  /** Its last day. Null while nothing ends it, and before `startsOn` when it never had one. */
  stopsOn: Date | null;
};

/** With its last day if another plan took the ones after it, which is before the day it was bought when it had none. */
type Described = Card & { takenOn: Date | null };

/** A contract's. One that closing ended has nothing left of its last day since `closedAt`. */
type Days = { closedAt: Date | null; startsOn: Date; stopsOn: Date | null };
type ToDay = (moment: Date) => Date;

const JUST_BEFORE_MS = 1;

function findEarliest(...days: readonly (Date | null)[]): Date | null {
  const known = days.filter((day) => day !== null);
  return known.length > 0 ? earliest(...known) : null;
}

/** The moment Stripe ends it, or ended it. */
function getEnd({
  cancelAt,
  cancelAtPeriodEnd,
  endedAt,
  periodEnd,
}: Pick<StoredCard, "cancelAt" | "cancelAtPeriodEnd" | "endedAt" | "periodEnd">): Date | null {
  return endedAt ?? cancelAt ?? (cancelAtPeriodEnd ? periodEnd : null);
}

/**
 * A day is one plan's, whole, so the day it ends on is still its own, until midnight. One that a failed payment had
 * paused when Stripe ended it, or when the company closed, gave nobody anything since, so its last day is the one
 * before that.
 */
function findLastDay(card: StoredCard, closedAt: Date | null, toDay: ToDay): Date | null {
  const end = findEarliest(getEnd(card), closedAt);
  const over = findEarliest(card.endedAt, closedAt);

  const paused = card.brandPeriods
    .flatMap((month) => listPauses(month))
    .find(({ from, to }) => over && from <= over && (to === null || to > over));

  if (paused) {
    return addDays(toDay(paused.from), -1);
  }

  return end && toDay(new Date(end.getTime() - JUST_BEFORE_MS));
}

/** The week a failed payment gives can end after its plan did, and then it closes nothing. */
const dropLaterPauses = (
  { brandPeriods }: StoredCard,
  endsAt: Date | null,
): StoredCard["brandPeriods"] =>
  brandPeriods.map(({ pauses, ...month }) => ({
    ...month,
    pauses: pauses.filter((moment) => !endsAt || moment <= endsAt),
  }));

/** One bought after another plan ended, on a day that one still has, has the days after it. */
function findFirstDay(
  { startedAt }: StoredCard,
  earlier: readonly Pick<Card, "stopsOn">[],
  toDay: ToDay,
) {
  const day = startedAt && toDay(startedAt);

  const had = earlier.flatMap(({ stopsOn }) =>
    day && stopsOn && stopsOn >= day ? [addDays(stopsOn, 1)] : [],
  );

  return day && latest(day, ...had);
}

/**
 * Two at once: the first one stays, and the other never has a day. One that a failed payment closed is still the
 * first until Stripe ends it, and ending it later gives the other no day either.
 */
function isSecond({ startedAt }: StoredCard, earlier: readonly Described[], toDay: ToDay): boolean {
  return earlier.some(({ endsAt, takenOn }) => {
    const isOverByThen = startedAt && takenOn && takenOn < toDay(startedAt);
    return !isOverByThen && (endsAt === null || (startedAt !== null && endsAt > startedAt));
  });
}

/**
 * Paid while the company was closed, or on a page left open since before it closed: closing ends the page too, whether
 * or not Stripe answered then.
 */
const isShut = (
  { pageOpenedAt, startedAt }: StoredCard,
  { closedAt, openedAt }: Closing,
): boolean =>
  startedAt !== null &&
  startedAt >= closedAt &&
  (openedAt === null || startedAt < openedAt || (pageOpenedAt ?? startedAt) <= closedAt);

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

/** Closing ended that contract before this card was bought. */
const isBefore = ({ closedAt }: Days, startedAt: Date | null): boolean =>
  closedAt !== null && startedAt !== null && closedAt <= startedAt;

function describeCard(
  card: StoredCard,
  {
    closings,
    contracts,
    earlier,
    now,
    toDay,
  }: {
    closings: readonly Closing[];
    contracts: readonly Days[];
    earlier: readonly Described[];
    now: Date;
    toDay: ToDay;
  },
): Described {
  const { startedAt } = card;
  const bought = startedAt && toDay(startedAt);
  const ownDay = findLastDay(card, null, toDay);

  const hasNone =
    isSecond(card, earlier, toDay) || closings.some((closing) => isShut(card, closing));

  // The first closing since ended it at that moment, and opening again erases nothing.
  const closing = closings.find((one) => !startedAt || startedAt < one.closedAt);
  const closedAt = closing?.closedAt ?? null;

  const over = contracts.filter((contract) => isBefore(contract, startedAt));
  const others = contracts.filter((contract) => !over.includes(contract));
  const lastDay = findLastDay(card, closedAt, toDay);
  const taken = hasNone ? addDays(bought ?? toDay(now), -1) : findTaken(bought, others);
  const stopsOn = findEarliest(lastDay, taken);
  const endsAt = findEarliest(getEnd(card), closedAt);

  return {
    ...card,
    brandPeriods: dropLaterPauses(card, endsAt),
    endsAt,
    isOver: (stopsOn !== null && stopsOn < toDay(now)) || (closedAt !== null && closedAt <= now),
    isTaken: stopsOn !== null && (ownDay === null || stopsOn < ownDay),
    lastDay,
    startsOn: findFirstDay(card, [...earlier, ...over], toDay),
    stopsOn,
    takenOn: taken,
  };
}

/** Give it every card and contract of theirs, contracts as `describeContracts` returns them. */
export function describeCards(
  cards: readonly StoredCard[],
  {
    calendarOf,
    contracts,
    now,
  }: {
    calendarOf: (organizationId: string | null) => Calendar;
    contracts: readonly Contract[];
    now: Date;
  },
): Card[] {
  const described: Described[] = [];

  const inTurn = cards.toSorted(
    (a, b) => Number(a.startedAt) - Number(b.startedAt) || a.id.localeCompare(b.id),
  );

  for (const card of inTurn) {
    const { referenceId } = card;
    const { closings, timeZone } = calendarOf(referenceId);

    const own = contracts.flatMap(({ organizationId, state, ...contract }) =>
      organizationId === referenceId && state === "agreed" && contract.startsOn
        ? [{ closedAt: contract.closedAt, startsOn: contract.startsOn, stopsOn: contract.stopsOn }]
        : [],
    );

    described.push(
      describeCard(card, {
        closings,
        contracts: own,
        earlier: described.filter((one) => one.referenceId === referenceId),
        now,
        toDay: (date) => getDateInTimeZone({ date, timeZone }),
      }),
    );
  }

  return described;
}

/** One paid while the company was closed, or beside another plan, was never a plan of theirs. */
export const hasDay = ({ startsOn, stopsOn }: Card) => !startsOn || !stopsOn || startsOn <= stopsOn;

/** Somebody can get in with it. One that failed goes on until `pauseCard` closes it. */
export function isOpen({ brandPeriods, isOver }: Card, now: Date): boolean {
  return !isOver && !brandPeriods.some((month) => isPausedAt(month, now));
}

/**
 * The one they pay for now, or that a payment that failed closed: what they can change, cancel or keep. One that
 * ended today comes after one bought since, which starts tomorrow.
 */
export function findCard(cards: readonly Card[]): Card | null {
  const left = cards.filter(({ isOver }) => !isOver);
  return left.find(({ endedAt }) => endedAt === null) ?? left[0] ?? null;
}
