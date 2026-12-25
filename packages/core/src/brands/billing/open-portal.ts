import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { db, foundRow } from "@zoonk/db";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { type BillingPress, type BillingPressAnswer } from "./billing-ask";

/** Cards, billing details and invoices only: canceling is on Billing, beside what it changes. */
export async function getPortalConfigurationId(): Promise<string> {
  const { data } = await stripeClient.billingPortal.configurations.list({
    active: true,
    limit: 100,
  });

  const own = data.find(({ metadata }) => metadata?.kind === COMPANY_KIND);

  const configuration =
    own ??
    (await stripeClient.billingPortal.configurations.create(
      {
        features: {
          customer_update: {
            allowed_updates: ["address", "email", "name", "tax_id"],
            enabled: true,
          },
          invoice_history: { enabled: true },
          payment_method_update: { enabled: true },
          subscription_cancel: { enabled: false },
        },
        metadata: { kind: COMPANY_KIND },
      },
      { idempotencyKey: "company-portal" },
    ));

  return configuration.id;
}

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
