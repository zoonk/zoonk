import { addIsoDays, daysBetweenIsoDays } from "@zoonk/utils/calendar-day";
import { listDays } from "./walk-plan";

export const CARD_MONTH = 30;
const CARD_WEEK = 7;
export const FIRST_DAY = "2027-01-01";

export const after = (day: string, days: number) => addIsoDays({ day, days });
const before = (day: string) => after(day, -1);

type Installment = { cents: number; dueOn: string };

export type Contract = {
  /** Another one took its place before its first day, or our team took it back. */
  isGone: boolean;
  from: string;
  installments: Installment[];
  name: string;
  stop: string | null;
  to: string;
};

type Card = {
  /** The first day it's no longer on. */
  end: string | null;
  failsNext: boolean;
  /** The first day of the month it didn't pay. */
  failedOn: string | null;
  from: string;
  isCanceled: boolean;
  paused: [from: string, to: string][];
};

/**
 * What our team, an owner and Stripe did, and by the simplest rules what that means for each day. It's written
 * apart from what it checks on purpose: day by day, where ours works from the whole list at once.
 */
export class PlanModel {
  card: Card | null = null;
  cards: Card[] = [];
  contracts: Contract[] = [];
  current: Contract | null = null;
  spentCents = 0;
  today = FIRST_DAY;

  /** From its first day a contract has the place of the ones agreed before it. */
  begin(contract: Contract): void {
    const older = new Set(this.contracts.slice(0, this.contracts.indexOf(contract)));
    const others = this.contracts.filter((one) => one !== contract && !one.isGone);

    for (const one of others) {
      if (older.has(one) && one.from >= contract.from && one.from <= contract.to) {
        one.isGone = true;
      } else if (one.from < contract.from && (!one.stop || one.stop >= contract.from)) {
        one.stop = before(contract.from);
      }
    }

    // One whose days all passed is cut by what began since.
    const [next] = others
      .filter(({ from, isGone }) => !isGone && from > contract.from && from <= this.today)
      .toSorted((a, b) => a.from.localeCompare(b.from));

    if (next) {
      contract.stop = before(next.from);
    } else {
      this.current = contract;
    }

    if (this.card && (!this.card.end || this.card.end > contract.from)) {
      this.endCard(contract.from);
    }
  }

  endCard(end: string): void {
    if (this.card) {
      this.card.end = end;
      this.unfail(end);
      this.card = null;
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

  isCardMonth(day: string): boolean {
    const passed = this.card ? daysBetweenIsoDays({ from: this.card.from, to: day }) : 0;
    return passed > 0 && passed % CARD_MONTH === 0;
  }

  isPaused(day: string): boolean {
    const failedOn = this.card?.failedOn;
    return Boolean(failedOn) && after(failedOn ?? day, CARD_WEEK) <= day;
  }

  /** The morning of the next day. True when something changes on it. */
  turnDay(): boolean {
    this.today = after(this.today, 1);
    const { current, today } = this;
    const hasEnded = current?.stop === before(today);

    if (hasEnded) {
      this.current = null;
    }

    const starting = this.contracts.findLast(({ from, isGone }) => !isGone && from === today);

    if (starting) {
      this.begin(starting);
    }

    const isNewMonth = this.isCardMonth(today);

    if (this.card && isNewMonth) {
      if (this.card.isCanceled) {
        this.endCard(today);
      } else if (this.card.failsNext && !this.card.failedOn) {
        this.card.failedOn = today;
      }
    }

    const closes = this.card?.failedOn && after(this.card.failedOn, CARD_WEEK) === today;
    return hasEnded || Boolean(starting) || isNewMonth || Boolean(closes);
  }

  getPlan(): "card" | "contract" | "none" {
    if (this.current) {
      return "contract";
    }

    return this.card ? "card" : "none";
  }

  hasContract(day: string): boolean {
    return this.contracts.some(
      ({ from, isGone, stop }) => !isGone && from <= day && (!stop || day <= stop),
    );
  }

  listBilledDays(): string[] {
    const cardDays = this.cards.map(({ end, from, paused }) =>
      listDays([[from, end ? before(end) : this.today]]).filter(
        (day) =>
          !this.hasContract(day) && !paused.some(([first, last]) => first <= day && day <= last),
      ),
    );

    const contractDays = listDays([[after(FIRST_DAY, -CARD_MONTH), this.today]]).filter((day) =>
      this.hasContract(day),
    );

    return [...new Set([...contractDays, ...cardDays.flat()])].toSorted();
  }

  /** What was agreed for everybody and is due while it ran, or was received already. */
  sumFixed(received: ReadonlySet<string>): number {
    return this.contracts
      .flatMap(({ installments, isGone, name, stop }) =>
        installments.filter(
          ({ dueOn }) => received.has(`${name} ${dueOn}`) || (!isGone && (!stop || dueOn <= stop)),
        ),
      )
      .reduce((total, { cents }) => total + cents, 0);
  }
}
