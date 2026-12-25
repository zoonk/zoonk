import { type PriceInfo } from "@zoonk/utils/currency";

type PlanPrices = { monthlyPrice: PriceInfo | null; yearlyPrice: PriceInfo | null };

const MONTHS_PER_YEAR = 12;

export function getMonthlyEquivalent({
  yearlyPrice,
}: {
  yearlyPrice: PriceInfo | null;
}): PriceInfo | null {
  if (!yearlyPrice) {
    return null;
  }

  return {
    amount: Math.round(yearlyPrice.amount / MONTHS_PER_YEAR),
    currency: yearlyPrice.currency,
  };
}

/** A yearly-savings claim only when Stripe's prices share a currency and the annual total is really lower. */
export function getYearlySavings({ monthlyPrice, yearlyPrice }: PlanPrices): PriceInfo | null {
  if (!monthlyPrice || !yearlyPrice) {
    return null;
  }

  if (monthlyPrice.currency !== yearlyPrice.currency) {
    return null;
  }

  const savedAmount = monthlyPrice.amount * MONTHS_PER_YEAR - yearlyPrice.amount;

  if (savedAmount <= 0) {
    return null;
  }

  return { amount: savedAmount, currency: yearlyPrice.currency };
}
