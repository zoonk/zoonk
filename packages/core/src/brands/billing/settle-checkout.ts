import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { countRows, prisma } from "@zoonk/db";
import { reconcileCompanyBill } from "./handle-company-event";

/**
 * Stripe's page sends whoever paid back before its event reaches us, and the event can come late or
 * never. So whether the company's last checkout was paid is read from Stripe itself.
 */
export async function hasUnsavedCheckout(organizationId: string): Promise<boolean> {
  const { stripeCustomerId: customer } = await prisma.orm.public.Organization.where({
    id: organizationId,
  })
    .select("stripeCustomerId")
    .firstOrThrow();

  if (!customer) {
    return false;
  }

  const { data } = await stripeClient.checkout.sessions.list({ customer, limit: 1 });
  const paid = data[0]?.status === "complete" ? data[0].subscription : null;
  const stripeSubscriptionId = typeof paid === "string" ? paid : paid?.id;

  return (
    stripeSubscriptionId !== undefined &&
    (await countRows(
      prisma.orm.public.Subscription.where({ provider: "stripe", stripeSubscriptionId }),
    )) === 0
  );
}

/** Brings the plan up to date after a checkout nobody told us about; false when there was none. */
export async function settleUnsavedCheckout(organizationId: string): Promise<boolean> {
  if (!(await hasUnsavedCheckout(organizationId))) {
    return false;
  }

  await reconcileCompanyBill(organizationId);
  return true;
}
