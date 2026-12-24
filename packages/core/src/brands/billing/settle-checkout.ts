import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { prisma } from "@zoonk/db";
import { reconcileCompanyBill } from "./handle-company-event";

type Checkout = Awaited<ReturnType<typeof stripeClient.checkout.sessions.list>>["data"][number];

export async function readLastCheckout(organizationId: string): Promise<Checkout | null> {
  const { stripeCustomerId: customer } = await prisma.organization.findUniqueOrThrow({
    select: { stripeCustomerId: true },
    where: { id: organizationId },
  });

  if (!customer) {
    return null;
  }

  const { data } = await stripeClient.checkout.sessions.list({ customer, limit: 1 });
  return data[0] ?? null;
}

/** Paid, and the plan it bought isn't saved here yet. */
async function isUnsaved(checkout: Checkout | null): Promise<boolean> {
  const paid = checkout?.status === "complete" ? checkout.subscription : null;
  const stripeSubscriptionId = typeof paid === "string" ? paid : paid?.id;

  return (
    stripeSubscriptionId !== undefined &&
    (await prisma.subscription.count({ where: { provider: "stripe", stripeSubscriptionId } })) === 0
  );
}

/**
 * Stripe's page sends whoever paid back before its event reaches us, and the event can come late or
 * never. So whether the company's last checkout was paid is read from Stripe itself.
 */
export async function hasUnsavedCheckout(organizationId: string): Promise<boolean> {
  return isUnsaved(await readLastCheckout(organizationId));
}

/** Brings the plan up to date after a checkout nobody told us about; false when there was none. */
export async function settleUnsavedCheckout(
  organizationId: string,
  checkout: Checkout | null,
): Promise<boolean> {
  if (!(await isUnsaved(checkout))) {
    return false;
  }

  await reconcileCompanyBill(organizationId);
  return true;
}
