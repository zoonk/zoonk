import { randomUUID } from "node:crypto";
import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import Stripe from "stripe";

type FakePrice = Pick<Stripe.Price, "currency" | "id" | "lookup_key"> &
  Partial<Pick<Stripe.Price, "unit_amount" | "unit_amount_decimal">>;

export const COMPANY_PRICE = {
  currency: "usd",
  id: "price_company",
  lookup_key: "company_monthly",
  recurring: { interval: "month", interval_count: 1 },
  unit_amount: 4900,
};

/** Its people and its AI are lines of their own, so the plan costs nothing in any currency. */
const TEAMS_PRICE = {
  currency: "usd",
  currency_options: Object.fromEntries(BILL_CURRENCIES.map((code) => [code, { unit_amount: 0 }])),
  id: "price_teams",
  lookup_key: "teams_monthly",
  recurring: { interval: "month", interval_count: 1 },
  unit_amount: 0,
};

/** Two dollars for each dollar of our AI. */
const AI_PRICE = {
  currency: "usd",
  id: "price_ai",
  lookup_key: "company_ai_usage",
  unit_amount_decimal: Stripe.Decimal.from("200"),
};

/** Every price there ever was, since one that lost its lookup key can still be read by its ID. */
export function makePrices() {
  const all: FakePrice[] = [{ ...COMPANY_PRICE }, { ...TEAMS_PRICE }, { ...AI_PRICE }];

  return {
    client: {
      list: async ({ lookup_keys: keys }: { lookup_keys: string[] }) => ({
        data: all.filter(({ lookup_key: key }) => key !== null && keys.includes(key)),
      }),
      retrieve: async (id: string) => all.find((price) => price.id === id),
    },
    /** Moves the AI price's lookup key to a new price, or off every price. */
    sellAiAt(cents: string | null) {
      for (const price of all.filter((entry) => entry.lookup_key === AI_PRICE.lookup_key)) {
        price.lookup_key = null;
      }

      if (cents !== null) {
        all.push({
          ...AI_PRICE,
          id: `price_${randomUUID()}`,
          unit_amount_decimal: Stripe.Decimal.from(cents),
        });
      }
    },
  };
}
