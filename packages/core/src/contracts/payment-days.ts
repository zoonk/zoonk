import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type ContractTerms } from "./contract-terms";

/** The same day some months later, or that month's last day when it has no such day. */
export function addMonths(day: string, months: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  const monthEnd = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0));
  monthEnd.setUTCDate(Math.min(monthEnd.getUTCDate(), date.getUTCDate()));
  return monthEnd.toISOString().slice(0, "YYYY-MM-DD".length);
}

const MONTHS_A_YEAR = 12;

function countMonth(day: string): number {
  const date = new Date(day);
  return date.getUTCFullYear() * MONTHS_A_YEAR + date.getUTCMonth();
}

function listDueDays({ endsOn, startsOn }: ContractTerms, everyMonths: number | null): string[] {
  const months = countMonth(endsOn) - countMonth(startsOn) + 1;

  const starts = Array.from({ length: months }, (_, index) => index).filter(
    (month) => month % (everyMonths ?? months) === 0 && addMonths(startsOn, month) <= endsOn,
  );

  return starts.map((month) => {
    const due = addIsoDays({ day: addMonths(startsOn, month + 1), days: -1 });
    return due < endsOn ? due : endsOn;
  });
}

/**
 * When each payment is due, a month after what it pays for starts, and how much. The amounts add up to the
 * price to the cent. A price for each person is counted later, so its amounts are still unknown.
 */
export function listPayments(terms: ContractTerms): { amount: number | null; dueOn: string }[] {
  const { price } = terms;

  if (!price) {
    return [];
  }

  const days = listDueDays(terms, price.payEveryMonths);

  if (price.unit === "personMonth") {
    return days.map((dueOn) => ({ amount: null, dueOn }));
  }

  const each = Math.floor(price.amount / days.length);
  const last = price.amount - each * (days.length - 1);

  return days.map((dueOn, index) => ({ amount: index === days.length - 1 ? last : each, dueOn }));
}
