import { join } from "node:path";
import Stripe from "stripe";
import { COMPANY_PLAN, SUBSCRIPTION_CENTS } from "../src/brands/billing/_utils/company-plan";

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

const { data } = await stripe.prices.list({ active: true, lookup_keys: [COMPANY_PLAN.lookupKey] });

const price =
  data[0] ??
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

if (price.unit_amount !== SUBSCRIPTION_CENTS || price.currency !== "usd") {
  throw new Error(`${price.id} already uses ${COMPANY_PLAN.lookupKey} with another amount.`);
}

process.stdout.write(
  `${data[0] ? "Found" : "Made"} ${price.id} in ${isLive ? "live" : "test"} mode\n`,
);
