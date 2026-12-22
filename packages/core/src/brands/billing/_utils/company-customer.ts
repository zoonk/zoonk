import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { prisma } from "@zoonk/db";

/**
 * The company's own Stripe customer, apart from its owner's. `customerType` keeps Better Auth, which
 * looks customers up by email, from putting a learner's Plus on it.
 */
export async function ensureCompanyCustomer({
  email,
  organizationId,
}: {
  email: string;
  organizationId: string;
}): Promise<string> {
  const organization = await prisma.organization.findUniqueOrThrow({
    select: { brandSite: { select: { claimedAt: true } }, name: true, stripeCustomerId: true },
    where: { id: organizationId },
  });

  if (organization.stripeCustomerId) {
    return organization.stripeCustomerId;
  }

  // Each owner of the page has their own, so an owner's late request never becomes the next one's.
  const claimedAt = organization.brandSite?.claimedAt ?? null;

  const customer = await stripeClient.customers.create(
    {
      email,
      metadata: { customerType: "organization", kind: COMPANY_KIND, organizationId },
      name: organization.name,
    },
    { idempotencyKey: `company-customer-${organizationId}-${claimedAt?.getTime() ?? "unclaimed"}` },
  );

  await prisma.organization.updateMany({
    data: { stripeCustomerId: customer.id },
    where: { brandSite: { claimedAt }, id: organizationId, stripeCustomerId: null },
  });

  const saved = await prisma.organization.findUniqueOrThrow({
    select: { stripeCustomerId: true },
    where: { id: organizationId },
  });

  return saved.stripeCustomerId ?? customer.id;
}
