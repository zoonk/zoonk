import { getMinorDigits } from "@zoonk/utils/currency";
import { type SchoolPlanName } from "../plans/school-plan";
import { getMonthPrice, getPriceCurrency } from "./prices";

export type Quote = {
  /** A month, in the currency's smallest unit. */
  amount: number;
  currency: string;
  perStudent: number;
  plan: SchoolPlanName;
  students: number;
};

/** What a month costs a school this size, where it is. A school with nobody in it yet pays for one, and brings the rest. */
export function quoteMonth({
  place,
  plan,
  students: counted,
}: {
  place: string;
  plan: SchoolPlanName;
  students: number;
}): Quote {
  const students = Math.max(1, counted);
  const currency = getPriceCurrency(place);
  const { bill, student } = getMonthPrice({ currency, plan, students });
  const toMinor = (units: number) => units * 10 ** getMinorDigits(currency);

  return { amount: toMinor(bill), currency, perStudent: toMinor(student), plan, students };
}
