import { randomUUID } from "node:crypto";
import Stripe from "stripe";

type CompanyPrice = Pick<Stripe.Price, "currency" | "id" | "lookup_key"> &
  Partial<Pick<Stripe.Price, "unit_amount" | "unit_amount_decimal">>;

export const COMPANY_PRICE = {
  currency: "usd",
  id: "price_company",
  lookup_key: "company_monthly",
  recurring: { interval: "month", interval_count: 1 },
  unit_amount: 4900,
};

/** Two dollars for each dollar of our AI. */
const AI_PRICE = {
  currency: "usd",
  id: "price_ai",
  lookup_key: "company_ai_usage",
  unit_amount_decimal: Stripe.Decimal.from("200"),
};

/** Every price companies ever had, since one that lost its lookup key can still be read by its ID. */
function createCompanyPrices() {
  const all: CompanyPrice[] = [{ ...COMPANY_PRICE }, { ...AI_PRICE }];

  /** Moves the AI price's lookup key to a new price, or off every price. */
  const sellAiAt = (cents: string | null) => {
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
  };

  return { all, sellAiAt };
}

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

/** What companies and schools pay, which somebody can change in Stripe's dashboard. */
export function createPrices() {
  const prices: Price[] = [];
  const company = createCompanyPrices();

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

  const client = {
    list: async ({ lookup_keys: keys }: { lookup_keys: string[] }) => ({
      data: [...prices.map((price) => structuredClone(price)), ...company.all].filter(
        ({ lookup_key: key }) => key !== null && keys.includes(key),
      ),
    }),
    retrieve: async (id: string) => [...prices, ...company.all].find((price) => price.id === id),
  };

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

  return { client, compare, get, sell, sellAiAt: company.sellAiAt };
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
