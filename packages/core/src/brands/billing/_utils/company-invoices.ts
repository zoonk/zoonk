import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { db } from "@zoonk/db";
import type Stripe from "stripe";

const INVOICES_READ = 1000;

/** The ones a customer still owes. Stripe keeps one our team wrote off apart from the ones it's trying. */
const OWED = ["open", "uncollectible"] as const satisfies Stripe.Invoice.Status[];

/** Every customer it paid with. One that was deleted in Stripe keeps its invoices, and the next one has its own. */
export async function listCustomers(organizationId: string): Promise<string[]> {
  const plans = await db.query.subscriptions.findMany({
    columns: { stripeCustomerId: true },
    where: { provider: "stripe", referenceId: organizationId },
  });

  return [...new Set(plans.flatMap(({ stripeCustomerId }) => stripeCustomerId ?? []))];
}

/** Everything that waits to be paid, however old, and what Stripe is about to ask for the first time. */
export async function listOwed(customers: readonly string[]): Promise<Stripe.Invoice[]> {
  const found = await Promise.all(
    customers.flatMap((customer) =>
      OWED.map((status) =>
        stripeClient.invoices
          .list({ customer, status })
          .autoPagingToArray({ limit: INVOICES_READ }),
      ),
    ),
  );

  return found.flat();
}

/** All of them: an invoice comes with its first ten. */
export async function readInvoiceLines({
  id,
  lines,
}: Stripe.Invoice): Promise<Stripe.InvoiceLineItem[]> {
  return lines.has_more
    ? stripeClient.invoices.listLineItems(id).autoPagingToArray({ limit: INVOICES_READ })
    : lines.data;
}

/** Our months it asks for: a renewal can have several, and a month can be on several invoices. */
export async function listPeriodIds(invoice: Stripe.Invoice): Promise<string[]> {
  const lines = await readInvoiceLines(invoice);
  return [...new Set(lines.flatMap(({ metadata }) => metadata.periodId ?? []))];
}
