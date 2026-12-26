import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";

/** Cards, billing details and invoices only: canceling is on the company's own page, beside what it changes. */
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
