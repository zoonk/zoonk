import { type Subscription, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

/** An active subscription of whoever `referenceId` is: a learner's Plus unless `plan` is a company's, which Stripe bills. */
export function subscriptionFixture({
  plan = "plus",
  ...attrs
}: FixtureAttrs<Subscription> & Pick<Subscription, "referenceId">) {
  return db
    .insert(tables.subscriptions)
    .values({ plan, provider: plan === "plus" ? "zoonk" : "stripe", status: "active", ...attrs })
    .returning()
    .then(foundRow);
}
