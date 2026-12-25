import { type Subscription } from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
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
  /** Its days are over. One that's over here and not in Stripe still has to be canceled. */
  isOver: boolean;
  /** Another plan took its days, before it ended by itself. */
  isTaken: boolean;
  /** Its last day by itself, whatever contract comes: the one Stripe ended it on, or its owner canceled it for. */
  lastDay: Date | null;
  /** Null for one from before we kept it, which began before any contract. */
  startsOn: Date | null;
  /** Its last day. Null while nothing ends it, and before `startsOn` when it never had one. */
  stopsOn: Date | null;
};

type Days = { startsOn: Date; stopsOn: Date | null };
type ToDay = (moment: Date) => Date;

const JUST_BEFORE_MS = 1;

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
 * closed when it ended gave nobody anything since, so its last day is the one before it closed.
 */
function findLastDay(card: StoredCard, toDay: ToDay): Date | null {
  const { brandPeriods, endedAt } = card;
  const end = getEnd(card);
  const closed = endedAt && brandPeriods.find((month) => isPausedAt(month, endedAt));

  if (closed?.pausedAt) {
    return addDays(toDay(closed.pausedAt), -1);
  }

  return end && toDay(new Date(end.getTime() - JUST_BEFORE_MS));
}

/** One bought after another ended, on a day that one still has, has the days after it. */
function findFirstDay({ startedAt }: StoredCard, earlier: readonly Card[], toDay: ToDay) {
  const day = startedAt && toDay(startedAt);

  const had = earlier.flatMap(({ stopsOn }) =>
    day && stopsOn && stopsOn >= day ? [addDays(stopsOn, 1)] : [],
  );

  return day && latest(day, ...had);
}

/** Two at once: the first one stays, and the other never has a day. */
function isSecond({ startedAt }: StoredCard, earlier: readonly Card[], toDay: ToDay): boolean {
  return earlier.some((card) => {
    const end = getEnd(card);
    const isOverByThen = startedAt && card.stopsOn && card.stopsOn < toDay(startedAt);
    return !isOverByThen && (end === null || (startedAt !== null && end > startedAt));
  });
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

function describeCard(
  card: StoredCard,
  {
    contracts,
    earlier,
    now,
    toDay,
  }: { contracts: readonly Days[]; earlier: readonly Card[]; now: Date; toDay: ToDay },
): Card {
  const { startedAt } = card;
  const bought = startedAt && toDay(startedAt);
  const lastDay = findLastDay(card, toDay);

  const taken = isSecond(card, earlier, toDay)
    ? addDays(bought ?? toDay(now), -1)
    : findTaken(bought, contracts);

  const ends = [lastDay, taken].filter((day) => day !== null);
  const stopsOn = ends.length > 0 ? earliest(...ends) : null;

  return {
    ...card,
    isOver: stopsOn !== null && stopsOn < toDay(now),
    isTaken: taken !== null && (lastDay === null || taken < lastDay),
    lastDay,
    startsOn: findFirstDay(card, earlier, toDay),
    stopsOn,
  };
}

/** Give it every card and contract of theirs, the oldest card first and contracts as `describeContracts` returns them. */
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
  const described: Card[] = [];

  for (const card of cards) {
    const { referenceId } = card;
    const timeZone = timeZoneOf(referenceId);

    const own = contracts.flatMap(({ organizationId, state, ...contract }) =>
      organizationId === referenceId && state === "agreed" && contract.startsOn
        ? [{ startsOn: contract.startsOn, stopsOn: contract.stopsOn }]
        : [],
    );

    described.push(
      describeCard(card, {
        contracts: own,
        earlier: described.filter((one) => one.referenceId === referenceId),
        now,
        toDay: (date) => getDateInTimeZone({ date, timeZone }),
      }),
    );
  }

  return described;
}

/** Paid while another plan had its days. */
export function hasNoDay({ startsOn, stopsOn }: Pick<Card, "startsOn" | "stopsOn">): boolean {
  return startsOn !== null && stopsOn !== null && stopsOn < startsOn;
}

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
