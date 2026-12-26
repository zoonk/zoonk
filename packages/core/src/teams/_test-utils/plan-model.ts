import { addAi, getAiUsed, getRate, isAlmostFull, openMonths } from "./model-ai";
import { after, before, findMonth, listMonths } from "./model-calendar";
import {
  CARD_CENTS,
  type ModelCard,
  type ModelContract,
  type ModelStay,
  billOver,
  failsIn,
  getClosedOn,
  getFirstDay,
  getLastTurned,
  getNextMonth,
  isCardOver,
  isEndedBy,
  isTurning,
  newCard,
} from "./model-plans";

const FIRST_DAY = "2027-01-01";

/**
 * What our team, an owner and Stripe did, written down as each was picked, and by the simplest rules what that
 * means for each day. It goes day by day and never asks our code anything, so what it works out is a second
 * opinion.
 */
export class PlanModel {
  card: ModelCard | null = null;
  readonly cards: ModelCard[] = [];
  readonly contracts: ModelContract[] = [];
  /** How many cards Stripe ever sold it, the ones that never had a day too. */
  bought = 0;
  isClosed = false;
  /** The hour Stripe turns the card's months at came today. */
  isHourPast = true;
  readonly people = new Map<string, ModelStay[]>();
  /** What the page to pay said for each person, in the company's currency. */
  personCents = CARD_CENTS;
  today: string;
  /** What a dollar is in it today. */
  usdRate = 1;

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

  /** One a closing ended still has that day, and lets nobody in. */
  getRunning(): ModelContract | null {
    return (
      this.contracts.find(
        (contract) => contract.closedAt === undefined && this.hasDay(contract, this.today),
      ) ?? null
    );
  }

  getNext(): ModelContract | null {
    return this.listStanding().find(({ from }) => from > this.today) ?? null;
  }

  /** Today when nothing has it, or else tomorrow. */
  getFirstStart(): string {
    const { today } = this;

    const hasToday =
      this.contracts.some((contract) => this.hasDay(contract, today)) ||
      this.cards.some((card) => this.hadToday(card));

    return hasToday ? after(today, 1) : today;
  }

  private hadToday(card: ModelCard): boolean {
    const { today } = this;

    return (
      (Boolean(card.knownFrom) || card.wasUnheard === true) &&
      this.getFirstDay(card) <= today &&
      (!card.end || today < card.end)
    );
  }

  /** The card that lets them in today. One bought since the company opened again does from the start. */
  private getHolder(): ModelCard | null {
    return (
      this.cards.find((card) => this.hadToday(card) && !card.isClosed) ??
      (this.card?.knownFrom && this.cards.some((one) => one.isClosed && this.hadToday(one))
        ? this.card
        : null)
    );
  }

  getFirstDay = (card: ModelCard): string => getFirstDay(this.cards, card);

  /** Only one can wait, so it takes back the one that does. */
  agree(contract: ModelContract): void {
    const next = this.getNext();

    if (next) {
      next.isTakenBack = true;
    }

    this.contracts.push(contract);

    // It opens every month there was until now, of the ones before it too.
    this.openNow();
  }

  /** On a day a contract has, beside another card, or on a page from before the company closed, it never has one. */
  payByCard({ isHeard = true, isOldPage = false } = {}): void {
    this.bought += 1;

    if (
      !isOldPage &&
      !this.isClosed &&
      !this.getRunning() &&
      (!this.card || isEndedBy(this.card, this.getStripeDay()))
    ) {
      this.card = {
        ...newCard(this.today, `pm_${this.bought}`),
        isHeard,
        knownFrom: isHeard ? this.today : null,
      };

      this.cards.push(this.card);
    }
  }

  /**
   * Resumed in Stripe with a new billing date: another month begins at once, and the one before stops at the pause. It's
   * two cards to the model, both paid by the same one.
   */
  restart(): void {
    const { card, today } = this;

    if (card?.pausedOn) {
      Object.assign(card, { end: card.pausedOn, isEnded: true, pausedOn: null });
      this.card = { ...newCard(today, card.method), failsNext: card.failsNext };
      this.cards.push(this.card);
    }
  }

  /** In the month it was in. */
  resume(day = this.today): void {
    this.unfail(day);

    if (this.card) {
      this.card.pausedThrough = null;
    }
  }

  /** The last day whose hour came. */
  getStripeDay = (): string => (this.isHourPast ? this.today : before(this.today));

  /** It has the day its month ends on too, until midnight. */
  cancelCard(): void {
    const { card } = this;

    if (card) {
      card.isCanceled = true;
      card.end = after(getNextMonth(card), 1);
    }
  }

  keepCard(): void {
    if (this.card && !isEndedBy(this.card, this.getStripeDay())) {
      this.card.isCanceled = false;
      this.card.end = null;
    }
  }

  /** The plan new AI goes on: the one that's on, unless a payment that failed closed it. */
  findPayer(): ModelCard | ModelContract | null {
    return this.getRunning() ?? (this.isOpen() ? this.getHolder() : null);
  }

  /** Every month of a contract there was until now. */
  openNow = (): void => openMonths(this.contracts, { until: this.today, usdRate: this.usdRate });

  rateOf = (plan: ModelCard | ModelContract | null): number => getRate(plan, this);

  isAlmostFull = (limitCents: number): boolean => isAlmostFull(this.findPayer(), limitCents, this);

  getAiUsed = (): number => getAiUsed(this.findPayer(), this.today);

  /** On this plan's month. False once it's over, when it's on nobody's. */
  spend(cents: number, plan = this.findPayer()): boolean {
    return addAi(plan, { cents, today: this.today, usdRate: this.usdRate });
  }

  /** What began on a plan goes on with it: a card that isn't paid has its month still, and one resumed is the same. */
  findStill(key: string): ModelCard | ModelContract | null {
    return (
      this.contracts.find(
        (one) => one.name === key && one.closedAt === undefined && this.hasDay(one, this.today),
      ) ??
      this.cards.findLast((one) => one.method === key && !isCardOver(one, this.today)) ??
      null
    );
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

  /**
   * Its card is over at this moment. Today was a day of it, on its last bill, so the next plan starts tomorrow, and
   * nobody gets in until then or until another card is bought. Opening again brings nothing back.
   */
  close(closedAt?: number): void {
    this.isClosed = true;
    const { card, today } = this;

    if (card) {
      card.isEnded = true;
      card.isClosed = true;
      card.closedAt = closedAt;
      card.closedBy = this.getStripeDay();
      this.endCard(this.isPaused() ? today : after(today, 1));
      this.card = null;
    }

    for (const one of this.cards) {
      one.isClosed = true;
    }
  }

  /** Its last bill left as it closed today, so who comes since isn't on it. */
  hasClosedToday(): boolean {
    return this.cards.some((card) => card.isClosed && this.hadToday(card));
  }

  open = () => Object.assign(this, { isClosed: false });

  /** Today is still its day, unless a payment that failed had closed it. One that would have later closes nothing. */
  endToday(): void {
    const { card, today } = this;

    if (card) {
      const isPaused = this.isPaused();
      Object.assign(card, { failedOn: isPaused ? card.failedOn : null, isEnded: true });
      this.endCard(isPaused ? today : after(today, 1));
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
    const closedOn = getClosedOn(this.card);

    if (card && closedOn && closedOn < day) {
      card.paused.push([closedOn, before(day)]);
    }

    if (card) {
      card.failedOn = null;
      card.heardOn = null;
      card.pausedOn = null;
    }
  }

  /** One that failed closes at the hour the card's months turn, and one our team paused at once. */
  isPaused(day = this.card?.pausedOn ? this.today : this.getStripeDay()): boolean {
    const closedOn = getClosedOn(this.card);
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
    return (
      !this.isClosed &&
      (this.getRunning() !== null || (this.getHolder() !== null && !this.isPaused()))
    );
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
      (card !== null && (running !== null || isTurning(card, this.today))) ||
      running !== yesterday ||
      (running !== null && findMonth(running.from, this.today).index !== month)
    );
  }

  /**
   * What Stripe did by ten in the morning, when each of the card's months began, and told us. A month is asked for by
   * the days it had here, however late we hear of it. One that was canceled has no other month.
   */
  hear(cards: readonly ModelCard[] = this.cards, { isBilled = true } = {}): void {
    if (isBilled && billOver(this.cards, this.today)) {
      this.openNow();
    }

    for (const card of cards) {
      card.isHeard = true;
      card.wasUnheard ||= card.isClosed && card.knownFrom === null;
      const isOver = isCardOver(card, this.today);

      if (card.knownFrom !== null || !isOver) {
        const until = getLastTurned(card, isOver ? null : this.getStripeDay());
        this.hearMonth(card, findMonth(card.from, until, card.bought).from);
        openMonths([card], { until: card.knownFrom ?? "", usdRate: this.usdRate });
      }
    }

    if (this.card?.isEnded && this.isPaused()) {
      this.endCard(this.today);
    }
  }

  private hearMonth(card: ModelCard, last: string): void {
    const { from, isCanceled, knownFrom } = card;
    const isNew = last > (knownFrom ?? from);

    if (isCanceled && isEndedBy(card, this.getStripeDay())) {
      card.isEnded = true;
    } else if (isNew || !knownFrom) {
      card.knownFrom = last;

      if (isNew && card === this.card && failsIn(card, last)) {
        card.failedOn = last;
        card.heardOn = this.today;
      }
    }
  }

  /** Our hourly job: every month that's over is on a closed bill. */
  runJob(): void {
    this.openNow();

    for (const contract of this.listStanding()) {
      const stop = this.findStop(contract);

      const until = stop && stop < this.today ? stop : this.today;

      for (const { index, to } of listMonths(contract.from, until)) {
        // One that a closing ended is over at that moment.
        if (contract.closedAt !== undefined || (stop && stop < to ? stop : to) < this.today) {
          contract.closed.add(index);
        }
      }
    }
  }
}
