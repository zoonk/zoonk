import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";

/** Cards, billing details and invoices only: canceling needs the owner's passkey, so it isn't offered here. */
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
  const company = await prisma.organization.findUniqueOrThrow({
    select: { stripeCustomerId: true },
    where: { id: organizationId },
  });

  return company.stripeCustomerId;
}

/** The card, the billing details and every invoice, on Stripe's own page. */
export const openBillingPortal = defineBrandAction({
  input: z.strictObject({}),
  read: async ({ organizationId }) =>
    (await findCustomer(organizationId))
      ? { details: {}, status: "ready" }
      : { problem: "gone", status: "refused" },
  returnPath: DASHBOARD_PATHS.billing,
  role: "owner",
  async run({ organizationId, slug }) {
    const customer = await findCustomer(organizationId);

    if (!customer) {
      return { problem: "gone", status: "refused" };
    }

    const session = await stripeClient.billingPortal.sessions.create({
      configuration: await getPortalConfigurationId(),
      customer,
      return_url: siteUrl({ path: DASHBOARD_PATHS.billing, slug }),
    });

    return { opensOnce: true, returnTo: session.url, status: "done" };
  },
});
