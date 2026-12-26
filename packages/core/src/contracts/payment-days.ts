import { addIsoDays, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { type ContractTerms } from "./contract-terms";

/** The same day some months later, or that month's last day when it has no such day. */
export function addMonths(day: string, months: number): string {
  const date = parseIsoDay(day);
  const monthEnd = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0));
  monthEnd.setUTCDate(Math.min(monthEnd.getUTCDate(), date.getUTCDate()));
  return toIsoDay(monthEnd);
}

const MONTHS_A_YEAR = 12;

function countMonth(day: string): number {
  const date = new Date(day);
  return date.getUTCFullYear() * MONTHS_A_YEAR + date.getUTCMonth();
}

/** The last day of each month of the contract, which starts on its own day and not on the 1st. */
function listMonthEnds({ endsOn, startsOn }: Pick<ContractTerms, "endsOn" | "startsOn">): string[] {
  const months = countMonth(endsOn) - countMonth(startsOn) + 1;

  return Array.from({ length: months }, (_, index) => index)
    .filter((month) => addMonths(startsOn, month) <= endsOn)
    .map((month) => {
      const end = addIsoDays({ day: addMonths(startsOn, month + 1), days: -1 });
      return end < endsOn ? end : endsOn;
    });
}

/**
 * When each payment is due and how much. A price agreed for everyone is paid from the first month, and its amounts
 * add up to the cent. Nobody knows what a price for each person comes to before its months are over, so it's
 * paid at their end and its amounts are still unknown.
 */
export function listPayments(terms: ContractTerms): { amount: number | null; dueOn: string }[] {
  const { price } = terms;

  if (!price) {
    return [];
  }

  const ends = listMonthEnds(terms);
  const every = price.payEveryMonths ?? ends.length;

  if (price.unit === "personMonth") {
    return ends
      .filter((day, month) => (month + 1) % every === 0 || day === ends.at(-1))
      .map((dueOn) => ({ amount: null, dueOn }));
  }

  const days = ends.filter((_, month) => month % every === 0);
  const each = Math.floor(price.amount / days.length);
  const last = price.amount - each * (days.length - 1);

  return days.map((dueOn, index) => ({ amount: index === days.length - 1 ? last : each, dueOn }));
}

/** What's asked for or was paid. Those due after its last day come back if what replaces it is taken back. */
export function listAskedPayments<Payment extends { dueOn: Date; paidOn: Date | null }>({
  endsOn,
  payments,
}: {
  endsOn: Date | null;
  payments: readonly Payment[];
}): Payment[] {
  return payments.filter(({ dueOn, paidOn }) => paidOn || !endsOn || dueOn <= endsOn);
}
