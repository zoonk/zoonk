import { addDays, addMonths, toIsoDay } from "@zoonk/utils/calendar-day";
import { type ContractTerms } from "./contract-terms";

const MONTHS_A_YEAR = 12;

function countMonth(day: string): number {
  const date = new Date(day);
  return date.getUTCFullYear() * MONTHS_A_YEAR + date.getUTCMonth();
}

function listDueDays({ endsOn, startsOn }: ContractTerms, everyMonths: number | null): string[] {
  const months = countMonth(endsOn) - countMonth(startsOn) + 1;

  const start = new Date(startsOn);

  const starts = Array.from({ length: months }, (_, index) => index).filter(
    (month) => month % (everyMonths ?? months) === 0 && toIsoDay(addMonths(start, month)) <= endsOn,
  );

  return starts.map((month) => {
    const due = toIsoDay(addDays(addMonths(start, month + 1), -1));
    return due < endsOn ? due : endsOn;
  });
}

/**
 * The amounts add up to the price to the cent. A price for each person is counted later, so its amounts are
 * still unknown.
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
