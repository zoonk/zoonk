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

export type ModelMonth = { from: string; index: number; to: string };

/** `shift`: how many days later it was here than in UTC, by which Stripe counts a card's months. */
export function getMonth(from: string, index: number, shift = 0): ModelMonth {
  const first = after(from, -shift);

  return {
    from: after(monthsAfter(first, index), shift),
    index,
    to: before(after(monthsAfter(first, index + 1), shift)),
  };
}

/** Which month of something that began on `from` a day is in. */
export function findMonth(from: string, day: string, shift = 0): ModelMonth {
  let month = getMonth(from, 0, shift);

  while (month.to < day) {
    month = getMonth(from, month.index + 1, shift);
  }

  return month;
}

/** Every month of something that began on `from`, until the one with this day. */
export function listMonths(from: string, until: string, shift = 0): ModelMonth[] {
  if (until < from) {
    return [];
  }

  const { index: last } = findMonth(from, until, shift);
  return Array.from({ length: last + 1 }, (_, index) => getMonth(from, index, shift));
}

export const total = (amounts: readonly number[]) =>
  amounts.reduce((sum, amount) => sum + amount, 0);
