import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { db, foundRow } from "@zoonk/db";
import { type CompanyInvoice } from "./bill-contract";
import type Stripe from "stripe";

const INVOICES_SHOWN = 24;

const INVOICE_STATUS: Partial<Record<Stripe.Invoice.Status, CompanyInvoice["status"]>> = {
  open: "due",
  paid: "paid",
  uncollectible: "due",
  void: "void",
};

/** Newest first, each with Stripe's own page for it. */
export async function listStripeInvoices(organizationId: string): Promise<CompanyInvoice[]> {
  const { stripeCustomerId: customer } = foundRow(
    await db.query.organizations.findFirst({
      columns: { stripeCustomerId: true },
      where: { id: organizationId },
    }),
  );

  if (!customer) {
    return [];
  }

  const { data } = await stripeClient.invoices.list({ customer, limit: INVOICES_SHOWN });

  return data.flatMap((invoice) => {
    const status = invoice.status && INVOICE_STATUS[invoice.status];

    return status
      ? [
          {
            amountCents: invoice.total,
            createdAt: new Date(invoice.created * 1000).toISOString(),
            id: invoice.id,
            periodId:
              invoice.lines.data.find((line) => line.metadata.periodId)?.metadata.periodId ?? null,
            status,
            url: invoice.hosted_invoice_url ?? null,
          },
        ]
      : [];
  });
}
