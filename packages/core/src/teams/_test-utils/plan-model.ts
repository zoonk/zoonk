import { type ModelMonth, after, before, findMonth, listMonths } from "./model-calendar";
import { type PayEvery } from "./plan-world";

const FIRST_DAY = "2027-01-01";
export const CARD_MONTH = 30;
const CARD_WEEK = 7;

export type ModelContract = {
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

export type ModelCard = {
  aiUsed: Map<number, number>;
  /** The first day it's no longer on. */
  end: string | null;
  failsNext: boolean;
  /** The first day of the month it didn't pay, and the day we heard. */
  failedOn: string | null;
  heardOn: string | null;
  from: string;
  isCanceled: boolean;
  /**
   * The first day of the last month we heard of. Null before Stripe said it was paid: nobody gets in, and it's asked
   * for nothing when a contract takes its place before we hear.
   */
  knownFrom: string | null;
  paused: [from: string, to: string][];
};

const newCard = (from: string): ModelCard => ({
  aiUsed: new Map(),
  end: null,
  failedOn: null,
  failsNext: false,
  from,
  heardOn: null,
  isCanceled: false,
  knownFrom: from,
  paused: [],
});

type Stay = { from: string; to: string | null };

export function getCardMonth(card: ModelCard, index: number): ModelMonth {
  const from = after(card.from, index * CARD_MONTH);
  return { from, index, to: after(from, CARD_MONTH - 1) };
}

/**
 * What our team, an owner and Stripe did, written down as each was picked, and by the simplest rules what that
 * means for each day. It goes day by day and never asks our code anything, so what it works out is a second
 * opinion.
 */
export class PlanModel {
  card: ModelCard | null = null;
  readonly cards: ModelCard[] = [];
  readonly contracts: ModelContract[] = [];
  /** A card's month begins at the hour it was bought, and not at midnight. */
  isCardHourPast = true;
  readonly people = new Map<string, Stay[]>();
  today: string;

  constructor(people: readonly string[], today = FIRST_DAY) {
    this.today = today;

    for (const name of people) {
      this.people.set(name, [{ from: today, to: null }]);
    }
  }

  /** By their first day. Each stops where the next one starts. */
  listStanding(): ModelContract[] {
    return this.contracts
      .filter(({ isTakenBack }) => !isTakenBack)
      .toSorted((a, b) => a.from.localeCompare(b.from));
  }

  findStop(contract: ModelContract): string | null {
    const next = this.listStanding().find(({ from }) => from > contract.from);
    const ends = [contract.endedOn, next ? before(next.from) : null].filter((day) => day !== null);
    return ends.toSorted()[0] ?? null;
  }

  hasDay(contract: ModelContract, day: string): boolean {
    const stop = this.findStop(contract);
    return !contract.isTakenBack && contract.from <= day && (!stop || day <= stop);
  }

  getRunning(): ModelContract | null {
    return this.contracts.find((contract) => this.hasDay(contract, this.today)) ?? null;
  }

  getNext(): ModelContract | null {
    return this.listStanding().find(({ from }) => from > this.today) ?? null;
  }

  /** Today when nothing has it, or else tomorrow. */
  getFirstStart(): string {
    const { today } = this;

    // One that was canceled has none from the day its month ends, though Stripe ends it later that day.
    const hasToday =
      this.contracts.some((contract) => this.hasDay(contract, today)) ||
      this.cards.some(({ end, isCanceled, knownFrom }) => {
        const stops = end ?? (isCanceled && knownFrom ? after(knownFrom, CARD_MONTH) : null);
        return knownFrom !== null && (!stops || today < stops);
      });

    return hasToday ? after(today, 1) : today;
  }

  /** Only one can wait, so it takes back the one that does. */
  agree(contract: ModelContract): void {
    const next = this.getNext();

    if (next) {
      next.isTakenBack = true;
    }

    this.contracts.push(contract);
  }

  /** On a day a contract has, it never has one. */
  payByCard(isHeard = true): void {
    if (!this.getRunning()) {
      this.card = { ...newCard(this.today), knownFrom: isHeard ? this.today : null };
      this.cards.push(this.card);
    }
  }

  /** The month new AI goes on: of the plan that's on, unless a payment that failed closed it. */
  private findUse(): { index: number; used: Map<number, number> } | null {
    const contract = this.getRunning();

    if (contract) {
      return { index: findMonth(contract.from, this.today).index, used: contract.aiUsed };
    }

    const day = this.isCardHourPast ? this.today : before(this.today);

    return this.card && this.isOpen()
      ? { index: this.findCardMonth(this.card, day).index, used: this.card.aiUsed }
      : null;
  }

  getAiUsed(): number {
    const use = this.findUse();
    return use?.used.get(use.index) ?? 0;
  }

  spend(cents: number): void {
    const use = this.findUse();

    if (use) {
      use.used.set(use.index, (use.used.get(use.index) ?? 0) + cents);
    }
  }

  come(name: string): void {
    this.people.set(name, [...(this.people.get(name) ?? []), { from: this.today, to: null }]);
  }

  go(name: string): void {
    const stay = this.people.get(name)?.at(-1);

    if (stay) {
      stay.to = this.today;
    }
  }

  isThere(name: string): boolean {
    return this.people.get(name)?.at(-1)?.to === null;
  }

  endCard(end: string): void {
    const { card } = this;

    if (card) {
      card.end = card.end && card.end < end ? card.end : end;
      this.unfail(end);
      this.card = null;
    }
  }

  /** It was paid, or it's over: closed from a week after it failed until the day before. */
  unfail(day: string): void {
    const { card } = this;
    const closedOn = this.getClosedOn();

    if (card && closedOn && closedOn < day) {
      card.paused.push([closedOn, before(day)]);
    }

    if (card) {
      card.failedOn = null;
      card.heardOn = null;
    }
  }

  /** A week after the month it didn't pay began, or the day we heard when that's later. */
  private getClosedOn(): string | null {
    const { failedOn, heardOn } = this.card ?? {};

    return failedOn && heardOn
      ? ([after(failedOn, CARD_WEEK), heardOn].toSorted().at(-1) ?? null)
      : null;
  }

  isPaused(day = this.today): boolean {
    const closedOn = this.getClosedOn();
    return closedOn !== null && closedOn <= day;
  }

  getPlan(): "card" | "contract" | "none" {
    if (this.getRunning()) {
      return "contract";
    }

    return this.card?.knownFrom ? "card" : "none";
  }

  /** Somebody can get in. */
  isOpen(): boolean {
    return this.getPlan() !== "none" && (this.getRunning() !== null || !this.isPaused());
  }

  /** The first moment of the next day. True when something changes on it. */
  turnDay(isHeard = true): boolean {
    const yesterday = this.getRunning();
    const month = yesterday && findMonth(yesterday.from, this.today).index;
    this.today = after(this.today, 1);
    this.isCardHourPast = false;
    const running = this.getRunning();
    const { card } = this;

    if (running) {
      this.endCard(running.from);
    } else if (isHeard) {
      this.hear();
    }

    return (
      (card !== null && (running !== null || this.isCardTurning(card))) ||
      running !== yesterday ||
      (running !== null && findMonth(running.from, this.today).index !== month)
    );
  }

  private isCardTurning(card: ModelCard): boolean {
    const { today } = this;
    const { failedOn, from } = card;

    return this.findCardMonth(card).from === today && from !== today
      ? true
      : failedOn !== null && after(failedOn, CARD_WEEK) === today;
  }

  findCardMonth(card: ModelCard, day = this.today): ModelMonth {
    let month = getCardMonth(card, 0);

    while (month.to < day) {
      month = getCardMonth(card, month.index + 1);
    }

    return month;
  }

  /**
   * What Stripe did by ten in the morning, when each of the card's months began, and told us. A plan that was canceled
   * ends with its month whenever we hear.
   */
  hear(): void {
    const { card } = this;

    // A month that turned before a contract took the card's place is still asked for, for the days it had.
    for (const one of this.cards) {
      if (one.end && one.knownFrom) {
        const last = this.findCardMonth(one, before(one.end)).from;
        one.knownFrom = last > one.knownFrom ? last : one.knownFrom;
      }
    }

    if (!card) {
      return;
    }

    const { from } = this.findCardMonth(card);
    const isTurned = card.knownFrom !== null && card.knownFrom < from;

    if (card.isCanceled && isTurned) {
      this.endCard(from);
      return;
    }

    if (card.failsNext && isTurned && !card.failedOn) {
      card.failedOn = from;
      card.heardOn = this.today;
    }

    card.knownFrom = from;
  }

  /** Our hourly job: every month that's over is on a closed bill. */
  runJob(): void {
    for (const contract of this.listStanding()) {
      const stop = this.findStop(contract);

      const until = stop && stop < this.today ? stop : this.today;

      for (const { index, to } of listMonths(contract.from, until)) {
        if ((stop && stop < to ? stop : to) < this.today) {
          contract.closed.add(index);
        }
      }
    }
  }
}
