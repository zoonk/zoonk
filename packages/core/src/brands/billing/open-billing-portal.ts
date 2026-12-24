import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { getPortalConfigurationId } from "./_utils/portal-configuration";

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
