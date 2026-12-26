import { after, before, findMonth, getMonth } from "./model-calendar";
import { type PayEvery } from "./sent-contract";

export type ModelStay = {
  from: string;
  /** By a count of all that happened, when it matters who came first on one day. */
  openedAt?: number;
  to: string | null;
  /** An import undone never was in the month that went on, nor on a plan that wasn't there yet. */
  undone?: { known: string[]; month: { from: string; plan: string } | null };
};

/** The moment the company closed, by a count of all that happened: whoever came after it was never on that plan. */
type Closed = { closedAt?: number };

export type ModelContract = Closed & {
  /** What a price has inside it each month, and null when AI is on the bill. */
  aiInside: number | null;
  /** Cents of AI by month. */
  aiUsed: Map<number, number>;
  closed: Set<number>;
  /** The last day that was agreed. */
  end: string;
  /** The last day our team chose. */
  endedOn: string | null;
  every: PayEvery;
  from: string;
  isTakenBack: boolean;
  name: string;
  /** Null to try it. */
  price: number | null;
  received: Map<string, string>;
  unit: "everyone" | "personMonth";
};

export type ModelCard = Closed & {
  aiUsed: Map<number, number>;
  /** The first day it's no longer on. The day Stripe ends it is still its own. */
  end: string | null;
  failsNext: boolean;
  /** The last day whose hour came when it began to fail: a month that turned by then was paid. */
  failsFrom?: string;
  /** The first day of the month it didn't pay, and the day we heard. */
  failedOn: string | null;
  heardOn: string | null;
  /** The day it was bought. */
  from: string;
  isCanceled: boolean;
  /** The last day whose hour came when the company closed, so no month begins after it. Null while it's open. */
  closedBy: string | null;
  /** The company closed while it was on, so it gives nothing since. */
  isClosed: boolean;
  /** In Stripe, and we heard, so nobody can change it anymore. */
  isEnded: boolean;
  /** Our team sees that it had one, also when its days were over by then. */
  isHeard: boolean;
  /**
   * The first day of the last month we heard of. Null before Stripe said it was paid: nobody gets in, and it's asked
   * for nothing when a contract takes its place before we hear.
   */
  knownFrom: string | null;
  method: string;
  /** The minute of the day it was bought, when its months turn. */
  minute?: number;
  paused: [from: string, to: string][];
  /** Our team paused it in Stripe that day, and nobody resumed it yet. */
  pausedOn?: string | null;
  /** The last day whose hour came when it was paused, so no month begins after it until somebody resumes it. */
  pausedThrough?: string | null;
  /** How many days later it was here than in UTC when it was bought. */
  shift?: number;
  /** Nobody told us of it before the company closed: nobody got in and it's asked for nothing, but it had the day. */
  wasUnheard?: boolean;
};

export const newCard = (from: string, method: string): ModelCard => ({
  aiUsed: new Map(),
  closedBy: null,
  end: null,
  failedOn: null,
  failsNext: false,
  from,
  heardOn: null,
  isCanceled: false,
  isClosed: false,
  isEnded: false,
  isHeard: true,
  knownFrom: from,
  method,
  paused: [],
});

/** What a plan goes by: a card by how it's paid, and a contract by its name. */
export const keyOf = (plan: ModelCard | ModelContract) =>
  "method" in plan ? plan.method : plan.name;

/** The first day of the month after the last one we heard of. */
export const getNextMonth = ({ from, knownFrom, shift }: ModelCard) =>
  getMonth(from, findMonth(from, knownFrom ?? from, shift).index + 1, shift).from;

const CARD_WEEK = 7;

/** Its month turns that day, or it ends, or it closes since it wasn't paid for a week. */
export const isTurning = ({ end, failedOn, from, shift }: ModelCard, today: string): boolean =>
  (findMonth(from, today, shift).from === today && from !== today) ||
  end === today ||
  (failedOn !== null && after(failedOn, CARD_WEEK) === today);

/** The first month that isn't paid: one that turned before it began to fail was. */
export const failsIn = (
  { failedOn, failsFrom = "", failsNext }: ModelCard,
  month: string,
): boolean => failsNext && !failedOn && month > failsFrom;

/** A week after the month it didn't pay began, or the day we heard when that's later. */
export function getClosedOn(card: ModelCard | null): string | null {
  const { failedOn, heardOn, pausedOn } = card ?? {};

  if (pausedOn) {
    return pausedOn;
  }

  return failedOn && heardOn
    ? ([after(failedOn, CARD_WEEK), heardOn].toSorted().at(-1) ?? null)
    : null;
}

export const isCardOver = ({ end, isClosed }: ModelCard, today: string): boolean =>
  isClosed || (end !== null && end <= today);

/** The last day a month of it could turn on, by the hour: not once it's over, closed or paused. */
export const getLastTurned = (
  { closedBy, end, from, pausedThrough }: ModelCard,
  stripeDay: string | null,
): string =>
  [stripeDay ?? (end && before(end)), closedBy, pausedThrough]
    .filter((day) => typeof day === "string")
    .toSorted()[0] ?? from;

export const isEndedBy = (card: ModelCard, stripeDay: string): boolean =>
  card.isEnded || (card.isCanceled && getNextMonth(card) <= stripeDay);

/** Our team paused it in Stripe. Another plan may have taken its place before we heard. */
export function pauseCard(
  card: ModelCard,
  {
    from,
    isReplaced,
    through,
    to,
  }: { from: string; isReplaced: boolean; through: string; to?: string | null },
): void {
  card.pausedThrough = through;

  if (!isReplaced) {
    card.pausedOn = from;
  } else if (card.end && from < card.end) {
    // Nobody resumed it, so its last day is the one before.
    Object.assign(card, to ? { paused: [...card.paused, [from, before(to)]] } : { end: from });
  }
}

/** Which cards a month that turned tells us of. Only one we don't know yet has us read them all. */
export function listNews(cards: readonly ModelCard[], stripeDay: string): ModelCard[] {
  const isUnknown = cards.some(
    ({ from, isHeard, shift }) => !isHeard && findMonth(from, stripeDay, shift).index > 0,
  );

  return cards.filter(({ isHeard }) => isHeard || isUnknown);
}

/** The month of it that AI goes on. A card's goes on until Stripe says that the next one began. */
export function findMonthOf(plan: ModelCard | ModelContract, today: string): number | null {
  if ("name" in plan) {
    return findMonth(plan.from, today).index;
  }

  return plan.knownFrom ? findMonth(plan.from, plan.knownFrom, plan.shift).index : null;
}
