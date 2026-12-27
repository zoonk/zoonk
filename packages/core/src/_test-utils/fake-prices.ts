import { randomUUID } from "node:crypto";

export type Price = {
  currency: string;
  currency_options: Record<string, { unit_amount: number }>;
  id: string;
  lookup_key: string | null;
  unit_amount: number;
};

export type FindPrice = (id: string) => Price;

/** A month of one student in each currency, by the key a school's plan is found with. None is what we charge. */
const SCHOOL_AMOUNTS = {
  schools_lessons_monthly: { brl: 1100, usd: 700 },
  schools_school_monthly: { brl: 400, usd: 300 },
};

export type SubscriptionPreview = {
  subscription: string;
  subscription_details: { items: [{ price: string; quantity: number }] };
};

type PlanRow = { currency: string; items: { data: [{ price: Price; quantity: number }] } };

/** The prices schools pay, which somebody can change in Stripe's dashboard. */
export function createPrices() {
  const prices: Price[] = [];

  /** A new price takes its key over, and the old one stays for whoever pays it. */
  function sell(
    lookupKey: keyof typeof SCHOOL_AMOUNTS,
    amounts: { usd: number } & Record<string, number>,
  ) {
    for (const price of prices) {
      price.lookup_key = price.lookup_key === lookupKey ? null : price.lookup_key;
    }

    prices.push({
      currency: "usd",
      currency_options: Object.fromEntries(
        Object.entries(amounts).map(([currency, amount]) => [currency, { unit_amount: amount }]),
      ),
      id: `price_${randomUUID()}`,
      lookup_key: lookupKey,
      unit_amount: amounts.usd,
    });
  }

  sell("schools_school_monthly", SCHOOL_AMOUNTS.schools_school_monthly);
  sell("schools_lessons_monthly", SCHOOL_AMOUNTS.schools_lessons_monthly);

  const get: FindPrice = (id) => {
    const price = prices.find((one) => one.id === id);

    if (!price) {
      throw new Error(`Stripe has no ${id}`);
    }

    return structuredClone(price);
  };

  const list = (keys: readonly string[]) =>
    structuredClone(prices.filter(({ lookup_key: key }) => key !== null && keys.includes(key)));

  /** What changing to another line costs on the month's first day. */
  function compare(
    row: Record<string, unknown>,
    { subscription_details: { items } }: SubscriptionPreview,
  ) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What a paid checkout wrote.
    const { currency, items: own } = row as PlanRow;
    const [now] = own.data;
    const [{ price, quantity }] = items;
    const next = toAmount({ currency, price: get(price), quantity });
    return next - toAmount({ currency, ...now });
  }

  return { compare, get, list, sell };
}

/** What a line of this price comes to, in a currency it has. */
export function toAmount({
  currency,
  price,
  quantity,
}: {
  currency: string;
  price: Price;
  quantity: number;
}): number {
  const option = price.currency_options[currency];

  if (!option) {
    throw new Error(`${price.id} has no ${currency}`);
  }

  return option.unit_amount * quantity;
}
