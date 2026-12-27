import { type Subscription } from "@zoonk/db";
import { getMinorDigits } from "@zoonk/utils/currency";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { toUsd } from "../../contracts/to-usd";
import { type PriceTable, findPrices, getPriceCurrency, quoteMonth } from "../billing/prices";
import { isSchoolPlanName } from "../plans/school-plan";

function countMonths({ endsOn, startsOn }: { endsOn: Date; startsOn: Date }): number {
  const days = (endsOn.getTime() - startsOn.getTime()) / MS_PER_DAY + 1;
  const daysAMonth = 365 / 12;
  return Math.max(1, Math.round(days / daysAMonth));
}

type Paid = Pick<Subscription, "plan" | "provider" | "seats"> & {
  contract: {
    currency: string | null;
    endsOn: Date | null;
    people: number | null;
    price: bigint | null;
    priceUnit: "everyone" | "personMonth";
    startsOn: Date | null;
  } | null;
};

/** One paid by card, at what the plan costs now: a school that subscribed before a price changed pays a little else. */
function getCardUsd({
  place,
  plan: { plan, seats },
  prices: table,
}: {
  place: string;
  plan: Paid;
  prices: PriceTable;
}): number | null {
  if (!seats || !isSchoolPlanName(plan)) {
    return null;
  }

  const prices = findPrices(table, getPriceCurrency(place));
  const { amount, currency } = quoteMonth({ plan, prices, students: seats });
  return toUsd({ amount: amount / 10 ** getMinorDigits(currency), currency });
}

/** What a plan pays in one month, in dollars. Null when it pays nothing, or in money we have no rate of. */
export function getPaidUsd({
  place,
  plan,
  prices,
}: {
  place: string;
  plan: Paid;
  /** Null while Stripe doesn't answer. */
  prices: PriceTable | null;
}): number | null {
  const { contract, provider } = plan;

  if (provider === "stripe") {
    return prices && getCardUsd({ place, plan, prices });
  }

  if (!contract?.price || !contract.currency || !contract.startsOn || !contract.endsOn) {
    return null;
  }

  const { currency, endsOn, people, price, priceUnit, startsOn } = contract;

  const { maximumFractionDigits = 2 } = new Intl.NumberFormat("en", {
    currency,
    style: "currency",
  }).resolvedOptions();

  const whole = Number(price) / 10 ** maximumFractionDigits;

  return toUsd({
    amount:
      priceUnit === "personMonth"
        ? whole * (people ?? 0)
        : whole / countMonths({ endsOn, startsOn }),
    currency,
  });
}
