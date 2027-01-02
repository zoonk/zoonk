import { type createFakeStripe } from "../../_test-utils/fake-stripe";
import { nameCustomer } from "../../_test-utils/name-customer";

/** The plan Stripe has once somebody of a company paid by card, which we haven't heard of yet. */
export async function payByCard(
  fake: ReturnType<typeof createFakeStripe>,
  {
    currency = "usd",
    organizationId,
    personCents = "500",
    startsAt = new Date(),
  }: { currency?: string; organizationId: string; personCents?: string; startsAt?: Date },
): Promise<string> {
  const customer = await nameCustomer(organizationId);
  const { id } = fake.addSubscription({ customer, organizationId, startsAt });

  fake.set("subscriptions", id, {
    currency,
    metadata: { kind: "company", organizationId, personCents },
  });

  return id;
}
