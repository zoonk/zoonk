import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { db, foundRow } from "@zoonk/db";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { getPortalConfigurationId } from "./_utils/portal-configuration";
import { type BillingPress, type BillingPressAnswer } from "./billing-ask";

async function findCustomer(organizationId: string): Promise<string | null> {
  const company = foundRow(
    await db.query.organizations.findFirst({
      columns: { stripeCustomerId: true },
      where: { id: organizationId },
    }),
  );

  return company.stripeCustomerId;
}

/** The card, the billing details and every invoice, on Stripe's own page. */
export async function openPortal({
  organizationId,
  slug,
}: Pick<BillingPress, "organizationId" | "slug">): Promise<BillingPressAnswer> {
  const customer = await findCustomer(organizationId);

  if (!customer) {
    return { problem: "gone", status: "refused" };
  }

  const session = await stripeClient.billingPortal.sessions.create({
    configuration: await getPortalConfigurationId(),
    customer,
    return_url: siteUrl({ path: DASHBOARD_PATHS.billing, slug }),
  });

  return { returnTo: session.url, status: "done" };
}
