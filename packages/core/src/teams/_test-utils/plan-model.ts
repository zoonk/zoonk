import { type ModelMonth, after, before, findMonth, getMonth, listMonths } from "./model-calendar";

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
  every: 1 | 3 | null;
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
  closed: Set<number>;
  /** The first day it's no longer on. */
  end: string | null;
  failsNext: boolean;
  /** The first day of the month it didn't pay. */
  failedOn: string | null;
  from: string;
  isCanceled: boolean;
  paused: [from: string, to: string][];
};

type Stay = { from: string; to: string | null };

const add = (used: Map<number, number>, month: number, cents: number) =>
  used.set(month, (used.get(month) ?? 0) + cents);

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
  readonly people = new Map<string, Stay[]>();
  today = FIRST_DAY;

  constructor(people: readonly string[]) {
    for (const name of people) {
      this.people.set(name, [{ from: FIRST_DAY, to: null }]);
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

  /** It takes back the one that waits, and any that began on its first day or later. */
  agree(contract: ModelContract): void {
    const { today } = this;

    for (const other of this.listStanding()) {
      if (other.from > today || other.from >= contract.from) {
        other.isTakenBack = true;
      }
    }

    this.contracts.push(contract);

    if (contract.from > today) {
      return;
    }

    // What was used in a month whose days it has now is on its bill with them, and a closed one stays.
    const month = findMonth(contract.from, today).index;

    const take = (used: Map<number, number>, isTaken: (index: number) => boolean) => {
      for (const [index, cents] of used) {
        if (isTaken(index)) {
          used.delete(index);
          add(contract.aiUsed, month, cents);
        }
      }
    };

    for (const { aiUsed, closed, from } of this.contracts.slice(0, -1)) {
      take(aiUsed, (index) => !closed.has(index) && getMonth(from, index).from >= contract.from);
    }

    for (const card of this.cards) {
      take(
        card.aiUsed,
        (index) => !card.closed.has(index) && getCardMonth(card, index).from >= contract.from,
      );
    }

    this.endCard(contract.from);
  }

  spend(cents: number): void {
    const contract = this.getRunning();

    if (contract) {
      add(contract.aiUsed, findMonth(contract.from, this.today).index, cents);
    } else if (this.card) {
      const { card, today } = this;
      let index = 0;

      while (getCardMonth(card, index).to < today) {
        index += 1;
      }

      add(card.aiUsed, index, cents);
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
      this.closeCards();
    }
  }

  /** It was paid, or it's over: closed from a week after it failed until the day before. */
  unfail(day: string): void {
    const { card } = this;
    const closedOn = card?.failedOn && after(card.failedOn, CARD_WEEK);

    if (card && closedOn && closedOn < day) {
      card.paused.push([closedOn, before(day)]);
    }

    if (card) {
      card.failedOn = null;
    }
  }

  isPaused(day = this.today): boolean {
    const failedOn = this.card?.failedOn;
    return Boolean(failedOn) && after(failedOn ?? day, CARD_WEEK) <= day;
  }

  getPlan(): "card" | "contract" | "none" {
    if (this.getRunning()) {
      return "contract";
    }

    return this.card ? "card" : "none";
  }

  /** The first moment of the next day. True when something changes on it. */
  turnDay(): boolean {
    const yesterday = this.getRunning();
    const month = yesterday && findMonth(yesterday.from, this.today).index;
    this.today = after(this.today, 1);
    const running = this.getRunning();
    const isCardTurned = this.turnCard();

    return (
      isCardTurned ||
      running !== yesterday ||
      (running !== null && findMonth(running.from, this.today).index !== month)
    );
  }

  /** What Stripe does at ten in the morning, when each of the card's months began. */
  private turnCard(): boolean {
    const { card, today } = this;

    if (!card) {
      return false;
    }

    const running = this.getRunning();

    if (running) {
      this.endCard(running.from);
      return true;
    }

    let isNewMonth = false;

    for (let index = 1; getCardMonth(card, index).from <= today; index += 1) {
      isNewMonth = getCardMonth(card, index).from === today;
    }

    if (isNewMonth && card.isCanceled) {
      this.endCard(today);
    } else if (isNewMonth && card.failsNext) {
      card.failedOn ??= today;
    }

    return isNewMonth || (card.failedOn !== null && after(card.failedOn, CARD_WEEK) === today);
  }

  private closeCards(): void {
    for (const card of this.cards) {
      for (let index = 0; getCardMonth(card, index).from <= this.today; index += 1) {
        if (card.end || getCardMonth(card, index).to < this.today) {
          card.closed.add(index);
        }
      }
    }
  }

  /** Our hourly job: every month that's over is on a closed bill. */
  runJob(): void {
    this.closeCards();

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
