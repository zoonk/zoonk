import { join } from "node:path";
import { text } from "node:stream/consumers";
import Stripe from "stripe";
import {
  AI_PRICE_LOOKUP_KEY,
  COMPANY_PLAN,
  SUBSCRIPTION_CENTS,
} from "../src/brands/billing/_utils/company-plan";

/** Invented. The live one is private, so it's never here, in an argument or in what this prints. */
const TEST_AI_DOLLARS = "2";

const CENTS_PER_DOLLAR = Stripe.Decimal.from(100);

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

function report(price: Stripe.Price, found: boolean): void {
  process.stdout.write(
    `${found ? "Found" : "Made"} ${price.id} (${price.lookup_key}) in ${isLive ? "live" : "test"} mode\n`,
  );
}

const foundPlan = await findPrice(COMPANY_PLAN.lookupKey);

const plan =
  foundPlan ??
  (await stripe.prices.create(
    {
      currency: "usd",
      lookup_key: COMPANY_PLAN.lookupKey,
      product_data: { name: "Zoonk for Brands" },
      recurring: { interval: "month" },
      unit_amount: SUBSCRIPTION_CENTS,
    },
    { idempotencyKey: `price-${COMPANY_PLAN.lookupKey}` },
  ));

if (plan.unit_amount !== SUBSCRIPTION_CENTS || plan.currency !== "usd") {
  throw new Error(`${plan.id} already uses ${COMPANY_PLAN.lookupKey} with another amount.`);
}

report(plan, Boolean(foundPlan));

/** In dollars, so what the environment variable held can be piped in as it is. */
async function readLiveAiDollars(): Promise<string> {
  const dollars = (await text(process.stdin)).trim();

  if (!/^\d+(?:\.\d{1,6})?$/u.test(dollars) || Number(dollars) <= 0) {
    throw new Error("Pipe in what a company pays for a dollar of our AI, in dollars.");
  }

  return dollars;
}

const foundAi = await findPrice(AI_PRICE_LOOKUP_KEY);

const ai =
  foundAi ??
  (await stripe.prices.create({
    currency: "usd",
    lookup_key: AI_PRICE_LOOKUP_KEY,
    product_data: { name: "Zoonk for Brands: one dollar of AI usage" },
    unit_amount_decimal: Stripe.Decimal.from(
      isLive ? await readLiveAiDollars() : TEST_AI_DOLLARS,
    ).mul(CENTS_PER_DOLLAR),
  }));

report(ai, Boolean(foundAi));
