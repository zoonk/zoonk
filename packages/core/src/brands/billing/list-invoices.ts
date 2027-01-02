import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { listCustomers, listOwed, listPeriodIds } from "./_utils/company-invoices";
import { type CompanyInvoice } from "./bill-contract";
import type Stripe from "stripe";

const INVOICES_SHOWN = 24;

const INVOICE_STATUS: Partial<Record<Stripe.Invoice.Status, CompanyInvoice["status"]>> = {
  open: "due",
  paid: "paid",
  uncollectible: "due",
  void: "void",
};

async function toCompanyInvoice(invoice: Stripe.Invoice): Promise<CompanyInvoice[]> {
  const status = invoice.status && INVOICE_STATUS[invoice.status];

  return status
    ? [
        {
          amountCents: invoice.total,
          createdAt: new Date(invoice.created * 1000).toISOString(),
          currency: invoice.currency,
          id: invoice.id,
          periodIds: await listPeriodIds(invoice),
          status,
          url: invoice.hosted_invoice_url ?? null,
        },
      ]
    : [];
}

/** The last ones and every one still owed, newest first, each with Stripe's own page for it. */
export async function listStripeInvoices(organizationId: string): Promise<CompanyInvoice[]> {
  const customers = await listCustomers(organizationId);

  const [owed, ...latest] = await Promise.all([
    listOwed(customers),
    ...customers.map(async (customer) => {
      const { data } = await stripeClient.invoices.list({ customer, limit: INVOICES_SHOWN });
      return data;
    }),
  ]);

  const byId = new Map([...latest.flat(), ...owed].map((invoice) => [invoice.id, invoice]));
  const sorted = [...byId.values()].toSorted((a, b) => b.created - a.created);
  const invoices = await Promise.all(sorted.map((invoice) => toCompanyInvoice(invoice)));
  return invoices.flat();
}
