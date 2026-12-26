import {
  type Bought,
  after,
  before,
  dayAt,
  findMonth,
  getMonth,
  listDays,
  turnOf,
} from "./model-calendar";
import { type PayEvery } from "./sent-contract";

/** What a person costs each month by card, when a test doesn't say. */
export const CARD_CENTS = 500;

export type ModelStay = {
  from: string;
  /** By a count of all that happened, when it matters who came first on one day. */
  openedAt?: number;
  to: string | null;
  /** An import undone never was in the month that went on, nor on a plan that wasn't there yet. */
  undone?: { known: string[]; month: { from: string; plan: string } | null };
};

/** Cents of a dollar that AI cost each month. */
type Dollars = Map<number, number>;

/** What a dollar was in the company's currency the day each month opened. */
type Rates = Map<number, number>;

/** The moment the company closed, by a count of all that happened: whoever came after it was never on that plan. */
type Closed = { closedAt?: number };

export type ModelContract = Closed & {
  aiDollars?: Dollars;
  /** What a price has inside it each month, and null when AI is on the bill. */
  aiInside: number | null;
  /** Cents of AI by month, in the company's currency, with what's under a cent. */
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
  rates?: Rates;
  received: Map<string, string>;
  unit: "everyone" | "personMonth";
};

export type ModelCard = Closed & {
  aiDollars?: Dollars;
  aiUsed: Map<number, number>;
  /** The moment, when a test's clocks can change: without it, each month begins on the same day of one. */
  bought?: Bought;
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
  /** Its last bill left, which opened the month of whatever plan came after it. */
  isBilled?: boolean;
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
  paused: [from: string, to: string][];
  /** Our team paused it in Stripe that day, and nobody resumed it yet. */
  pausedOn?: string | null;
  /** The last day whose hour came when it was paused, so no month begins after it until somebody resumes it. */
  pausedThrough?: string | null;
  rates?: Rates;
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

/** One bought on the last day of another starts on the next. */
export function getFirstDay(cards: readonly ModelCard[], card: ModelCard): string {
  const earlier = cards.slice(0, cards.indexOf(card)).map(({ end }) => end ?? "");
  return [card.from, ...earlier].toSorted().at(-1) ?? card.from;
}

/** The first day of the month after the last one we heard of. */
export const getNextMonth = ({ bought, from, knownFrom }: ModelCard) =>
  getMonth(from, findMonth(from, knownFrom ?? from, bought).index + 1, bought).from;

const CARD_WEEK = 7;
const WEEK_MS = 604_800_000;

/** A week after the month that began that day, to the second. */
function getWeekEnd({ bought, from }: ModelCard, day: string): string {
  return bought
    ? dayAt(turnOf(bought, findMonth(from, day, bought).index) + WEEK_MS, bought.timeZone)
    : after(day, CARD_WEEK);
}

/** Its month turns that day, or it ends, or it closes since it wasn't paid for a week. */
export const isTurning = (card: ModelCard, today: string): boolean =>
  (findMonth(card.from, today, card.bought).from === today && card.from !== today) ||
  card.end === today ||
  (card.failedOn !== null && getWeekEnd(card, card.failedOn) === today);

/** Whether what Stripe does to it today is done by now: its month turns, or its unpaid week ends. */
export function isHourPast({ bought, from }: ModelCard, today: string, now: number): boolean {
  if (!bought) {
    return true;
  }

  const { index } = findMonth(from, today, bought);

  const moments = [index - 1, index, index + 1].flatMap((month) =>
    month < 0 ? [] : [turnOf(bought, month), turnOf(bought, month) + WEEK_MS],
  );

  return !moments.some((moment) => dayAt(moment, bought.timeZone) === today && moment > now);
}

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

  return card && failedOn && heardOn
    ? ([getWeekEnd(card, failedOn), heardOn].toSorted().at(-1) ?? null)
    : null;
}

export const isCardOver = ({ end, isClosed }: ModelCard, today: string): boolean =>
  isClosed || (end !== null && end <= today);

/** The last bill of each card that's over leaves, once. It answers whether one did. */
export function billOver(cards: readonly ModelCard[], today: string): boolean {
  const leaving = cards.filter(
    (card) => card.knownFrom && !card.isBilled && isCardOver(card, today),
  );

  for (const card of leaving) {
    card.isBilled = true;
  }

  return leaving.length > 0;
}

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

/** How many days its month has left, today too. */
export function countDaysLeft(plan: ModelCard | ModelContract, today: string): number {
  const { to } = findMonth(plan.from, today, "bought" in plan ? plan.bought : undefined);
  return listDays(today, to).length;
}

/** Whether nobody told us, for so many days, of the month it's in. */
export function isUnheardFor(
  card: ModelCard,
  { days, today }: { days: number; today: string },
): boolean {
  const { from } = findMonth(card.from, today, card.bought);
  return !isCardOver(card, today) && from > (card.knownFrom ?? "") && after(from, days) <= today;
}

/** Which cards a month that turned tells us of. Only one we don't know yet has us read them all. */
export function listNews(cards: readonly ModelCard[], stripeDay: string): ModelCard[] {
  const isUnknown = cards.some(
    ({ bought, from, isHeard }) => !isHeard && findMonth(from, stripeDay, bought).index > 0,
  );

  return cards.filter(({ isHeard }) => isHeard || isUnknown);
}

/** The month of it that AI goes on. A card's goes on until Stripe says that the next one began. */
export function findMonthOf(plan: ModelCard | ModelContract, today: string): number | null {
  if ("name" in plan) {
    return findMonth(plan.from, today).index;
  }

  return plan.knownFrom ? findMonth(plan.from, plan.knownFrom, plan.bought).index : null;
}
