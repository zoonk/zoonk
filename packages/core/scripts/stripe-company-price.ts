import { join } from "node:path";
import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import Stripe from "stripe";
import { COMPANY_PLAN, SUBSCRIPTION_CENTS } from "../src/brands/billing/_utils/company-plan";
import { TEAMS_PLAN } from "../src/teams/money/_utils/teams-plan";

const isLive = process.argv.includes("--live");

if (!process.env.STRIPE_SECRET_KEY) {
  process.loadEnvFile(join(import.meta.dirname, "../../../apps/api/.env"));
}

const key = process.env.STRIPE_SECRET_KEY ?? "";

if (!key.startsWith(isLive ? "sk_live_" : "sk_test_")) {
  throw new Error(
    isLive
      ? "--live needs a live STRIPE_SECRET_KEY in the environment."
      : "STRIPE_SECRET_KEY isn't a test key. Pass --live to make the live price.",
  );
}

const stripe = new Stripe(key);

type MonthlyPrice = {
  cents: number;
  /** Every currency it charges, dollars included. */
  currencies: readonly string[];
  lookupKey: string;
  product: string;
};

function hasAmounts(price: Stripe.Price, { cents, currencies }: MonthlyPrice): boolean {
  return (
    price.currency === DEFAULT_CURRENCY &&
    currencies.every((currency) => price.currency_options?.[currency]?.unit_amount === cents)
  );
}

async function findOrMakePrice(asked: MonthlyPrice): Promise<string> {
  const { cents, currencies, lookupKey, product } = asked;

  const { data } = await stripe.prices.list({
    active: true,
    expand: ["data.currency_options"],
    lookup_keys: [lookupKey],
  });

  const others = currencies.filter((currency) => currency !== DEFAULT_CURRENCY);

  const price =
    data[0] ??
    (await stripe.prices.create(
      {
        currency: DEFAULT_CURRENCY,
        currency_options: Object.fromEntries(
          others.map((currency) => [currency, { unit_amount: cents }]),
        ),
        expand: ["currency_options"],
        lookup_key: lookupKey,
        product_data: { name: product },
        recurring: { interval: "month" },
        unit_amount: cents,
      },
      { idempotencyKey: `price-${lookupKey}` },
    ));

  if (!hasAmounts(price, asked)) {
    throw new Error(`${price.id} already uses ${lookupKey} with other amounts.`);
  }

  return `${data[0] ? "Found" : "Made"} ${price.id} for ${product} in ${isLive ? "live" : "test"} mode\n`;
}

const lines = await Promise.all([
  findOrMakePrice({
    cents: SUBSCRIPTION_CENTS,
    currencies: [DEFAULT_CURRENCY],
    lookupKey: COMPANY_PLAN.lookupKey,
    product: "Zoonk for Brands",
  }),
  // People and AI are lines we add each month from our own count, so the plan itself is free.
  findOrMakePrice({
    cents: 0,
    currencies: BILL_CURRENCIES,
    lookupKey: TEAMS_PLAN.lookupKey,
    product: "Zoonk for Teams",
  }),
]);

process.stdout.write(lines.join(""));
