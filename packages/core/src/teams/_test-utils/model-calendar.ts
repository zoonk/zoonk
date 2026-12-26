/**
 * The model's own days, months and sums, so a mistake in ours can't be in both. Days are written as 2027-01-31, so
 * they sort as text.
 */
const MS_PER_DAY = 86_400_000;
const ISO_DAY = 10;

export function after(day: string, days: number): string {
  return new Date(Date.parse(day) + days * MS_PER_DAY).toISOString().slice(0, ISO_DAY);
}

export const before = (day: string) => after(day, -1);

export function listDays(from: string, to: string): string[] {
  const days: string[] = [];

  for (let day = from; day <= to; day = after(day, 1)) {
    days.push(day);
  }

  return days;
}

/** January 31 and a month is the last day of February. */
function monthsAfter(day: string, months: number): string {
  const [year = 0, month = 0, date = 0] = day.split("-").map(Number);

  const first = new Date(Date.UTC(year, month - 1 + months, 1))
    .toISOString()
    .slice(0, "2027-01-".length);

  for (let last = date; ; last -= 1) {
    const found = `${first}${String(last).padStart(2, "0")}`;

    if (!Number.isNaN(Date.parse(found)) && after(found, 0) === found) {
      return found;
    }
  }
}

const clocks = new Map<string, Intl.DateTimeFormat>();

/** The day it is somewhere at a moment, as people there write it. */
export function dayAt(moment: number, timeZone: string): string {
  const clock = clocks.get(timeZone) ?? new Intl.DateTimeFormat("en-CA", { timeZone });
  clocks.set(timeZone, clock);
  return clock.format(moment);
}

/**
 * The moment a card was bought, and where. Stripe begins each of its months at that moment of a month in UTC, which can
 * be another hour here once the clocks changed, and so another day.
 */
export type Bought = { at: number; timeZone: string };

export function turnOf({ at }: Bought, index: number): number {
  const day = new Date(at).toISOString().slice(0, ISO_DAY);
  return Date.parse(monthsAfter(day, index)) + (at % MS_PER_DAY);
}

export type ModelMonth = { from: string; index: number; to: string };

/** A card's months are by the moment it was bought, and any other's by the day it began. */
export function getMonth(from: string, index: number, bought?: Bought): ModelMonth {
  const firstOf = (month: number) =>
    bought ? dayAt(turnOf(bought, month), bought.timeZone) : monthsAfter(from, month);

  return { from: firstOf(index), index, to: before(firstOf(index + 1)) };
}

/** Which month of something that began on `from` a day is in. */
export function findMonth(from: string, day: string, bought?: Bought): ModelMonth {
  let month = getMonth(from, 0, bought);

  while (month.to < day) {
    month = getMonth(from, month.index + 1, bought);
  }

  return month;
}

/** Every month of something that began on `from`, until the one with this day. */
export function listMonths(from: string, until: string, bought?: Bought): ModelMonth[] {
  if (until < from) {
    return [];
  }

  const { index: last } = findMonth(from, until, bought);
  return Array.from({ length: last + 1 }, (_, index) => getMonth(from, index, bought));
}

export const total = (amounts: readonly number[]) =>
  amounts.reduce((sum, amount) => sum + amount, 0);
