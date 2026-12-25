import { after, before, findMonth, getMonth, listMonths } from "./model-calendar";
import { type PayEvery } from "./plan-world";

const FIRST_DAY = "2027-01-01";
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
  /** The first day it's no longer on. The day Stripe ends it is still its own. */
  end: string | null;
  failsNext: boolean;
  /** The first day of the month it didn't pay, and the day we heard. */
  failedOn: string | null;
  heardOn: string | null;
  /** The day it was bought. */
  from: string;
  isCanceled: boolean;
  /** In Stripe, and we heard, so nobody can change it anymore. */
  isEnded: boolean;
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
  isEnded: false,
  knownFrom: from,
  paused: [],
});

type Stay = { from: string; to: string | null };

const getNextMonth = ({ from, knownFrom }: ModelCard) =>
  getMonth(from, findMonth(from, knownFrom ?? from).index + 1).from;

/**
 * What our team, an owner and Stripe did, written down as each was picked, and by the simplest rules what that
 * means for each day. It goes day by day and never asks our code anything, so what it works out is a second
 * opinion.
 */
export class PlanModel {
  card: ModelCard | null = null;
  readonly cards: ModelCard[] = [];
  readonly contracts: ModelContract[] = [];
  /** The hour Stripe turns the card's months at came today. */
  isHourPast = true;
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

    const hasToday =
      this.contracts.some((contract) => this.hasDay(contract, today)) || this.getHolder() !== null;

    return hasToday ? after(today, 1) : today;
  }

  /** The card whose day today is. */
  private getHolder(): ModelCard | null {
    const { today } = this;

    return (
      this.cards.find(
        (card) =>
          card.knownFrom && this.getFirstDay(card) <= today && (!card.end || today < card.end),
      ) ?? null
    );
  }

  /** One bought on the last day of another starts on the next. */
  getFirstDay(card: ModelCard): string {
    const earlier = this.cards.slice(0, this.cards.indexOf(card)).map(({ end }) => end ?? "");
    return [card.from, ...earlier].toSorted().at(-1) ?? card.from;
  }

  /** Only one can wait, so it takes back the one that does. */
  agree(contract: ModelContract): void {
    const next = this.getNext();

    if (next) {
      next.isTakenBack = true;
    }

    this.contracts.push(contract);
  }

  /** On a day a contract has, or beside another card, it never has one. */
  payByCard(isHeard = true): void {
    if (!this.getRunning() && (!this.card || this.isEndedInStripe(this.card))) {
      this.card = { ...newCard(this.today), knownFrom: isHeard ? this.today : null };
      this.cards.push(this.card);
    }
  }

  /** The last day whose hour came. */
  private getStripeDay(): string {
    return this.isHourPast ? this.today : before(this.today);
  }

  private isEndedInStripe(card: ModelCard): boolean {
    return card.isEnded || (card.isCanceled && getNextMonth(card) <= this.getStripeDay());
  }

  /** It has the day its month ends on too, until midnight. */
  cancelCard(): void {
    const { card } = this;

    if (card) {
      card.isCanceled = true;
      card.end = after(getNextMonth(card), 1);
    }
  }

  keepCard(): void {
    if (this.card && !this.isEndedInStripe(this.card)) {
      this.card.isCanceled = false;
      this.card.end = null;
    }
  }

  /** The month new AI goes on: of the plan that's on, unless a payment that failed closed it. */
  private findUse(): { index: number; used: Map<number, number> } | null {
    const contract = this.getRunning();

    if (contract) {
      return { index: findMonth(contract.from, this.today).index, used: contract.aiUsed };
    }

    // A card's month goes on until Stripe says that the next one began.
    const card = this.isOpen() ? this.getHolder() : null;

    return card?.knownFrom
      ? { index: findMonth(card.from, card.knownFrom).index, used: card.aiUsed }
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

  /** Today is still its day, unless a payment that failed had closed it. */
  endToday(): void {
    const { card, today } = this;

    if (card) {
      card.isEnded = true;
      this.endCard(this.isPaused() ? today : after(today, 1));
    }
  }

  private endCard(end: string): void {
    const { card } = this;

    if (card) {
      card.end = card.end && card.end < end ? card.end : end;
      this.leaveCard();
    }
  }

  private leaveCard(): void {
    const { card, today } = this;

    if (card?.end && card.end <= today) {
      this.unfail(card.end);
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

  /** It closes at the hour the card's months turn. */
  isPaused(day = this.getStripeDay()): boolean {
    const closedOn = this.getClosedOn();
    return closedOn !== null && closedOn <= day;
  }

  getPlan(): "card" | "contract" | "none" {
    if (this.getRunning()) {
      return "contract";
    }

    return this.hasCard() ? "card" : "none";
  }

  /** One that a payment that failed closed is still theirs to pay. */
  hasCard(): boolean {
    return Boolean(this.card?.knownFrom) || this.getHolder() !== null;
  }

  /** Somebody can get in. */
  isOpen(): boolean {
    return this.getRunning() !== null || (this.getHolder() !== null && !this.isPaused());
  }

  /** The first moment of the next day. True when something changes on it. */
  turnDay(): boolean {
    const yesterday = this.getRunning();
    const month = yesterday && findMonth(yesterday.from, this.today).index;
    this.today = after(this.today, 1);
    this.isHourPast = false;
    const running = this.getRunning();
    const { card } = this;

    if (running) {
      this.endCard(running.from);
    }

    this.leaveCard();

    return (
      (card !== null && (running !== null || this.isCardTurning(card))) ||
      running !== yesterday ||
      (running !== null && findMonth(running.from, this.today).index !== month)
    );
  }

  private isCardTurning({ end, failedOn, from }: ModelCard): boolean {
    const { today } = this;

    return (
      (findMonth(from, today).from === today && from !== today) ||
      end === today ||
      (failedOn !== null && after(failedOn, CARD_WEEK) === today)
    );
  }

  /**
   * What Stripe did by ten in the morning, when each of the card's months began, and told us. A month is asked for by
   * the days it had here, however late we hear of it. One that was canceled has no other month.
   */
  hear(): void {
    for (const card of this.cards) {
      const { end, from, isCanceled, knownFrom } = card;
      const isOver = end !== null && end <= this.today;

      if (knownFrom !== null || !isOver) {
        const last = findMonth(from, isOver ? before(end) : this.getStripeDay()).from;
        const known = knownFrom ?? from;

        if (isCanceled && this.isEndedInStripe(card)) {
          card.isEnded = true;
        } else if (last > known || !knownFrom) {
          card.knownFrom = last;
          this.failMonth(card, last > known ? last : null);
        }
      }
    }

    if (this.card?.isEnded && this.isPaused()) {
      this.endCard(this.today);
    }
  }

  private failMonth(card: ModelCard, from: string | null): void {
    if (from && card === this.card && card.failsNext && !card.failedOn) {
      card.failedOn = from;
      card.heardOn = this.today;
    }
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
