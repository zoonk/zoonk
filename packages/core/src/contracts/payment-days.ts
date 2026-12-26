import {
  addDays,
  addMonths,
  countWholeMonths,
  earliest,
  toIsoDay,
} from "@zoonk/utils/calendar-day";
import { type Contract } from "./contract";
import { type ContractTerms } from "./contract-terms";

/** The last day of each month of the contract, which starts on its own day and not on the 1st. */
function listMonthEnds(firstDay: Date, lastDay: Date): Date[] {
  return Array.from({ length: countWholeMonths(firstDay, lastDay) + 1 }, (_, month) =>
    earliest(addDays(addMonths(firstDay, month + 1), -1), lastDay),
  );
}

function splitPrice(price: number, count: number): number[] {
  const each = Math.floor(price / count);

  return Array.from({ length: count }, (_, index) =>
    index === count - 1 ? price - each * index : each,
  );
}

/**
 * What's known on the day it's agreed: a price for everybody, in installments that add up to it to the cent. A
 * price for each person has none, since nobody knows yet how many there will be.
 */
export function listInstallments({
  endsOn,
  price,
  startsOn,
}: Pick<ContractTerms, "endsOn" | "price" | "startsOn">): { amount: number; dueOn: string }[] {
  if (price?.unit !== "everyone") {
    return [];
  }

  const ends = listMonthEnds(new Date(startsOn), new Date(endsOn));
  const every = price.payEveryMonths ?? ends.length;
  const days = ends.filter((_, month) => month % every === 0);
  const amounts = splitPrice(price.amount, days.length);

  return days.map((day, index) => ({ amount: amounts[index] ?? 0, dueOn: toIsoDay(day) }));
}

/**
 * The days whose people and AI one payment asks for, by any of them. It's due on the last one, and its amount is
 * known the day after. They're the months it's paid by, counted from the contract's first day. What's paid at once
 * is asked for on the last day that was agreed, and AI on top of a price for everybody each month. Past the last
 * day that was agreed it goes on at the same pace, and by the month when it was paid at once.
 */
export function getCountedDays(
  {
    endsOn,
    payEveryMonths,
    price,
    priceUnit,
    startsOn,
    stopsOn,
  }: Pick<Contract, "endsOn" | "payEveryMonths" | "price" | "priceUnit" | "startsOn" | "stopsOn">,
  day: Date,
): { from: Date; to: Date } | null {
  if (!startsOn || !endsOn) {
    return null;
  }

  const month = countWholeMonths(startsOn, day);
  const lastAgreed = countWholeMonths(startsOn, endsOn);
  const isAgreed = month <= lastAgreed;
  const atOnce = isAgreed && price !== null && priceUnit === "personMonth" ? lastAgreed + 1 : 1;
  const every = payEveryMonths ?? atOnce;
  const start = isAgreed ? 0 : lastAgreed + 1;
  const first = start + Math.floor((month - start) / every) * every;
  const last = isAgreed ? Math.min(first + every - 1, lastAgreed) : first + every - 1;
  const to = addDays(addMonths(startsOn, last + 1), -1);

  return { from: addMonths(startsOn, first), to: stopsOn ? earliest(to, stopsOn) : to };
}
