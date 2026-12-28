import { join } from "node:path";
import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import Stripe from "stripe";
import {
  AI_PRICE_LOOKUP_KEY,
  COMPANY_PLAN,
  SUBSCRIPTION_CENTS,
} from "../src/brands/billing/_utils/company-plan";
import { TEAMS_PLAN } from "../src/teams/money/_utils/teams-plan";

/** Invented. The live one is private, so it's never here or in what this prints. */
const TEST_AI_CENTS = 200;

const isLive = process.argv.includes("--live");

if (!process.env.STRIPE_SECRET_KEY) {
  process.loadEnvFile(join(import.meta.dirname, "../../../apps/api/.env"));
}

const key = process.env.STRIPE_SECRET_KEY ?? "";

if (!key.startsWith(isLive ? "sk_live_" : "sk_test_")) {
  throw new Error(
    isLive
      ? "--live needs a live STRIPE_SECRET_KEY in the environment."
      : "STRIPE_SECRET_KEY isn't a test key. Pass --live to make the live prices.",
  );
}

const stripe = new Stripe(key);

async function findPrice(lookupKey: string): Promise<Stripe.Price | undefined> {
  const { data } = await stripe.prices.list({ active: true, lookup_keys: [lookupKey] });
  return data[0];
}

type NewPrice = Stripe.PriceCreateParams & { lookup_key: string; unit_amount: number };

/** The one Stripe has under that key, made the first time. One that asks for another amount is somebody's to look at. */
async function ensurePrice({
  amountIsOurs = true,
  ...input
}: NewPrice & { amountIsOurs?: boolean }) {
  const found = await findPrice(input.lookup_key);

  const price =
    found ?? (await stripe.prices.create(input, { idempotencyKey: `price-${input.lookup_key}` }));

  if (amountIsOurs && (price.unit_amount !== input.unit_amount || price.currency !== "usd")) {
    throw new Error(`${price.id} already uses ${input.lookup_key} with another amount.`);
  }

  process.stdout.write(
    `${found ? "Found" : "Made"} ${price.id} (${price.lookup_key}) in ${isLive ? "live" : "test"} mode\n`,
  );
}

await ensurePrice({
  currency: "usd",
  lookup_key: COMPANY_PLAN.lookupKey,
  product_data: { name: "Zoonk for Brands" },
  recurring: { interval: "month" },
  unit_amount: SUBSCRIPTION_CENTS,
});

await ensurePrice({
  currency: "usd",
  currency_options: Object.fromEntries(
    BILL_CURRENCIES.filter((code) => code !== "usd").map((code) => [code, { unit_amount: 0 }]),
  ),
  lookup_key: TEAMS_PLAN.lookupKey,
  product_data: { name: "Zoonk for Teams" },
  recurring: { interval: "month" },
  unit_amount: 0,
});

if (isLive && !(await findPrice(AI_PRICE_LOOKUP_KEY))) {
  throw new Error(
    `The live AI price is private, so make it in Stripe's dashboard: a one-off price in dollars, with the lookup key ${AI_PRICE_LOOKUP_KEY}, of what a company pays for one dollar of our AI.`,
  );
}

await ensurePrice({
  amountIsOurs: false,
  currency: "usd",
  lookup_key: AI_PRICE_LOOKUP_KEY,
  product_data: { name: "One dollar of AI usage" },
  unit_amount: TEST_AI_CENTS,
});
