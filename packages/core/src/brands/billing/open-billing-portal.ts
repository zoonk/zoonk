import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { prisma } from "@zoonk/db";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";

/** Cards, billing details and invoices only: canceling needs the owner's passkey, so it isn't offered here. */
async function getConfigurationId(): Promise<string> {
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

export async function openBillingPortal({
  organizationId,
}: { organizationId?: string } = {}): Promise<
  BrandRefusal | { status: "noPlan" } | { status: "ready"; url: string }
> {
  const actor = await getBrandActor({ organizationId, role: "owner" });

  if (actor.status !== "ready") {
    return actor;
  }

  const company = await prisma.organization.findUniqueOrThrow({
    select: { stripeCustomerId: true },
    where: { id: actor.organizationId },
  });

  if (!company.stripeCustomerId) {
    return { status: "noPlan" };
  }

  const session = await stripeClient.billingPortal.sessions.create({
    configuration: await getConfigurationId(),
    customer: company.stripeCustomerId,
    return_url: siteUrl({ path: DASHBOARD_PATHS.billing, slug: actor.slug }),
  });

  return { status: "ready", url: session.url };
}
