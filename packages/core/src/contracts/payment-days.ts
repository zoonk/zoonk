import {
  addDays,
  addMonths,
  countWholeMonths,
  daysBetween,
  earliest,
  toIsoDay,
} from "@zoonk/utils/calendar-day";
import { type ContractTerms } from "./contract-terms";

type Agreed = {
  /** Null when it's paid at once. */
  everyMonths: number | null;
  firstDay: Date;
  /** The one agreed on. A contract can go on after it. */
  lastDay: Date;
};

/** The last day of each month of the contract, which starts on its own day and not on the 1st. */
function listMonthEnds({ firstDay, lastDay }: Pick<Agreed, "firstDay" | "lastDay">): Date[] {
  return Array.from({ length: countWholeMonths(firstDay, lastDay) + 1 }, (_, month) =>
    earliest(addDays(addMonths(firstDay, month + 1), -1), lastDay),
  );
}

/**
 * When a month of a price for each person is paid, by a day of it. Nobody knows the amount before its months are
 * over, so each payment comes at the end of the months it's for, or with the contract's last day. Past that day
 * it goes on at the same pace, and what was paid at once goes on by the month.
 */
export function getPersonPaymentDay({ everyMonths, firstDay, lastDay }: Agreed, day: Date): Date {
  const isAgreed = day <= lastDay;

  if (isAgreed && everyMonths === null) {
    return lastDay;
  }

  const every = everyMonths ?? 1;
  const paid = Math.floor(countWholeMonths(firstDay, day) / every) + 1;
  const due = addDays(addMonths(firstDay, paid * every), -1);
  return isAgreed ? earliest(due, lastDay) : due;
}

function listDays(agreed: Agreed, unit: "everyone" | "personMonth"): Date[] {
  const ends = listMonthEnds(agreed);

  return unit === "personMonth"
    ? ends.filter((day) => daysBetween(day, getPersonPaymentDay(agreed, day)) === 0)
    : ends.filter((_, month) => month % (agreed.everyMonths ?? ends.length) === 0);
}

function splitPrice(price: number, count: number): number[] {
  const each = Math.floor(price / count);

  return Array.from({ length: count }, (_, index) =>
    index === count - 1 ? price - each * index : each,
  );
}

/**
 * The amounts add up to the price to the cent. A price for each person is counted later, so its amounts are
 * still unknown.
 */
export function listPayments({
  endsOn,
  price,
  startsOn,
}: Pick<ContractTerms, "endsOn" | "price" | "startsOn">): {
  amount: number | null;
  dueOn: string;
}[] {
  if (!price) {
    return [];
  }

  const days = listDays(
    { everyMonths: price.payEveryMonths, firstDay: new Date(startsOn), lastDay: new Date(endsOn) },
    price.unit,
  );

  const amounts = price.unit === "personMonth" ? null : splitPrice(price.amount, days.length);
  return days.map((day, index) => ({ amount: amounts?.[index] ?? null, dueOn: toIsoDay(day) }));
}
