import { type Subscription } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { toUsd } from "../../contracts/to-usd";
import { getMonthPrice, getPriceCurrency } from "../billing/prices";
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

/** What a plan pays in one month, in dollars. Null when it pays nothing, or in money we have no rate of. */
export function getPaidUsd({ place, plan }: { place: string; plan: Paid }): number | null {
  const { contract, plan: name, provider, seats } = plan;

  if (provider === "stripe") {
    const currency = getPriceCurrency(place);

    return seats && isSchoolPlanName(name)
      ? toUsd({ amount: getMonthPrice({ currency, plan: name, students: seats }).bill, currency })
      : null;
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
