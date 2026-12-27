import { getEnvironment } from "@zoonk/utils/environment";
import Stripe from "stripe";
import { stripeE2EFetch } from "./e2e-fetch";

/** The schools app has only a key that reads prices, since the API does everything that moves money. */
const stripeKey = process.env.STRIPE_SECRET_KEY || process.env.STRIPE_PRICES_KEY;

export const stripeClient = new Stripe(stripeKey || "sk_test_dummykey1234567890", {
  ...(getEnvironment() === "e2e" && { httpClient: Stripe.createFetchHttpClient(stripeE2EFetch) }),
});
