import { getMinorDigits } from "@zoonk/utils/currency";
import { type SchoolPlanName } from "../plans/school-plan";
import { PRICES, getPricePlace, getYearPrice } from "./prices";

export type Quote = {
  /** A year, in the currency's smallest unit. */
  amount: number;
  currency: string;
  /** Null when the smallest bill is what's paid. */
  perStudent: number | null;
  plan: SchoolPlanName;
  students: number;
};

/** What a year costs a school this size, where it is. */
export function quoteYear({
  isPublic,
  place,
  plan,
  students,
}: {
  isPublic: boolean | null;
  place: string;
  plan: SchoolPlanName;
  students: number;
}): Quote {
  const pricePlace = getPricePlace({ isPublic, place });
  const { currency } = PRICES[pricePlace];
  const { bill, isSmallest, student } = getYearPrice({ place: pricePlace, plan, students });
  const toMinor = (units: number) => units * 10 ** getMinorDigits(currency);

  return {
    amount: toMinor(bill),
    currency,
    perStudent: isSmallest ? null : toMinor(student),
    plan,
    students,
  };
}
