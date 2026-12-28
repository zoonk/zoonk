import { type Subscription, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

/** An invented price: two dollars for each dollar of our AI. */
export const TEST_AI_PRICE = 2;

const MICROS_PER_DOLLAR = 1_000_000;

/** An active subscription of whoever `referenceId` is: a learner's Plus unless `plan` is a company's, which Stripe bills. */
export function subscriptionFixture({
  plan = "plus",
  ...attrs
}: FixtureAttrs<Subscription> & Pick<Subscription, "referenceId">) {
  return db
    .insert(tables.subscriptions)
    .values({
      aiPriceMicros: plan === "plus" ? null : TEST_AI_PRICE * MICROS_PER_DOLLAR,
      plan,
      provider: plan === "plus" ? "zoonk" : "stripe",
      status: "active",
      ...attrs,
    })
    .returning()
    .then(foundRow);
}
