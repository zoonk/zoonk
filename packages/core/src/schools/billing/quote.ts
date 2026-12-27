import { getMinorDigits } from "@zoonk/utils/currency";
import { type SchoolPlanName } from "../plans/school-plan";
import { PRICES, getMonthPrice, getPricePlace } from "./prices";

export type Quote = {
  /** A month, in the currency's smallest unit. */
  amount: number;
  currency: string;
  perStudent: number;
  plan: SchoolPlanName;
  students: number;
};

/** What a month costs a school this size, where it is. */
export function quoteMonth({
  place,
  plan,
  students,
}: {
  place: string;
  plan: SchoolPlanName;
  students: number;
}): Quote {
  const pricePlace = getPricePlace(place);
  const { currency } = PRICES[pricePlace];
  const { bill, student } = getMonthPrice({ place: pricePlace, plan, students });
  const toMinor = (units: number) => units * 10 ** getMinorDigits(currency);

  return { amount: toMinor(bill), currency, perStudent: toMinor(student), plan, students };
}
