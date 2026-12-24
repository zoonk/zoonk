import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND, type OrganizationKind } from "@zoonk/auth/stripe/company-events";
import { type TransactionClient } from "@zoonk/db";

/**
 * The company's own Stripe customer, apart from its owner's. `customerType` keeps Better Auth, which
 * looks customers up by email, from putting a learner's Plus on it. Call it under the team's lock,
 * which a page changing hands takes too, so nobody's email reaches the next owner's invoices.
 */
export async function ensureCompanyCustomer(
  tx: TransactionClient,
  {
    email,
    kind = COMPANY_KIND,
    organizationId,
  }: { email: string; kind?: OrganizationKind; organizationId: string },
): Promise<string> {
  const organization = await tx.organization.findUniqueOrThrow({
    select: { brandSite: { select: { claimedAt: true } }, name: true, stripeCustomerId: true },
    where: { id: organizationId },
  });

  if (organization.stripeCustomerId) {
    return organization.stripeCustomerId;
  }

  // Each owner of the page has their own, though Stripe remembers a key for a day.
  const claimedAt = organization.brandSite?.claimedAt?.getTime() ?? "unclaimed";

  const customer = await stripeClient.customers.create(
    {
      email,
      metadata: { customerType: "organization", kind, organizationId },
      name: organization.name,
    },
    { idempotencyKey: `company-customer-${organizationId}-${claimedAt}` },
  );

  await tx.organization.update({
    data: { stripeCustomerId: customer.id },
    where: { id: organizationId },
  });

  return customer.id;
}
