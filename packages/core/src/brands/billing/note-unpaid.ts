import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { db, matching, tables } from "@zoonk/db";
import { getStripeId } from "./_utils/stripe-id";
import type Stripe from "stripe";

const INVOICES_READ = 100;

/** Stripe tries a card for two weeks, then leaves the invoice as it is, and nobody else would tell us. */
function findUnpaidSince(invoice: Stripe.Invoice): Date | null {
  const { attempt_count: attempts, status, status_transitions: moments } = invoice;
  const isUnpaid = attempts > 0 && (status === "open" || status === "uncollectible");

  // The invoice's own day, so hearing of it late doesn't make it less late.
  return isUnpaid && moments.finalized_at ? toDate(moments.finalized_at) : null;
}

/** The months on it, which an invoice of a renewal says on its lines. */
function listPeriodIds({ lines }: Stripe.Invoice): string[] {
  const ids = lines.data.flatMap(({ metadata }) => metadata.periodId ?? []);
  return [...new Set(ids)];
}

async function writeUnpaid(organizationId: string, invoice: Stripe.Invoice): Promise<void> {
  await db
    .update(tables.brandPeriods)
    .set({ unpaidSince: findUnpaidSince(invoice) })
    .where(matching.brandPeriods({ id: { in: listPeriodIds(invoice) }, organizationId }));
}

/** Read fresh, so the order of its events and their repeats never matter. Whose it is, its customer says. */
export async function noteInvoice(invoiceId: string): Promise<string | null> {
  const invoice = await stripeClient.invoices.retrieve(invoiceId);
  const customer = getStripeId(invoice.customer);

  const company = customer
    ? await db.query.organizations.findFirst({
        columns: { id: true },
        where: { stripeCustomerId: customer },
      })
    : null;

  if (!company) {
    return null;
  }

  await writeUnpaid(company.id, invoice);
  return company.id;
}

/**
 * What a card refused, and whether it was paid since, also when nobody told us or our team settled it in Stripe. Only
 * an open one can be news of a refusal, and once one of theirs was refused, all of them are read to see it settled.
 */
export async function checkUnpaid({
  customer,
  organizationId,
}: {
  customer: string;
  organizationId: string;
}): Promise<void> {
  const known = await db.$count(
    tables.brandPeriods,
    matching.brandPeriods({ organizationId, unpaidSince: { isNotNull: true } }),
  );

  const invoices = await stripeClient.invoices
    .list({ customer, ...(known === 0 && { status: "open" }) })
    .autoPagingToArray({ limit: INVOICES_READ });

  await Promise.all(invoices.map((invoice) => writeUnpaid(organizationId, invoice)));
}
