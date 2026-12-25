import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { type BrandPeriod, type TransactionClient, db, eq, tables } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getTeamsTag } from "../../teams/access/run-teams-capability";
import { listCustomers, listOwed, listPeriodIds } from "./_utils/company-invoices";
import { lockPlan } from "./_utils/lock-bill";
import { getStripeId } from "./_utils/stripe-id";
import type Stripe from "stripe";

/**
 * Stripe tries a card for two weeks, then leaves the invoice as it is, and nobody else would tell us. One our team
 * wrote off there is still owed.
 */
function findUnpaidSince(invoice: Stripe.Invoice): Date | null {
  const { attempt_count: attempts, status, status_transitions: moments } = invoice;
  const isUnpaid = status === "uncollectible" || (status === "open" && attempts > 0);

  // The invoice's own day, so hearing of it late doesn't make it less late.
  return isUnpaid && moments.finalized_at ? toDate(moments.finalized_at) : null;
}

/** The months on it, of a plan of the customer it asks, which can be one the company had before. */
async function findMonths(tx: TransactionClient, invoice: Stripe.Invoice): Promise<BrandPeriod[]> {
  const customer = getStripeId(invoice.customer);
  const ids = await listPeriodIds(invoice);

  return customer && ids.length > 0
    ? tx.query.brandPeriods.findMany({
        where: { id: { in: ids }, subscription: { stripeCustomerId: customer } },
      })
    : [];
}

/**
 * Whether one invoice is still owed. A month's lines can be on several, so what one says is kept apart from the
 * others. It's read fresh, by one at a time, so the order of its events and their repeats never matter.
 */
export async function noteInvoice(invoiceId: string): Promise<void> {
  const changed = await db.transaction(
    async (tx) => {
      await lockPlan(tx, invoiceId);
      const invoice = await stripeClient.invoices.retrieve(invoiceId);
      const since = findUnpaidSince(invoice);
      const months = since ? await findMonths(tx, invoice) : [];

      if (since && months.length > 0) {
        const written = await tx
          .insert(tables.brandUnpaidInvoices)
          .values(months.map(({ id }) => ({ periodId: id, since, stripeInvoiceId: invoiceId })))
          .onConflictDoNothing()
          .returning();

        return written.length > 0 ? months : [];
      }

      const settled = await tx.query.brandUnpaidInvoices.findMany({
        where: { stripeInvoiceId: invoiceId },
        with: { period: { columns: { organizationId: true } } },
      });

      await tx
        .delete(tables.brandUnpaidInvoices)
        .where(eq(tables.brandUnpaidInvoices.stripeInvoiceId, invoiceId));

      return settled.map(({ period }) => period);
    },
    { timeoutMs: 30_000 },
  );

  const companies = new Set(changed.map(({ organizationId }) => organizationId));

  if (companies.size > 0) {
    revalidateCourseContent([...companies].map((id) => getTeamsTag(id)));
  }
}

/**
 * What a card refused, and whether it was paid since, also when nobody told us or our team settled it in Stripe: every
 * invoice Stripe has as owed, and every one we do.
 */
export async function checkUnpaid(organizationId: string): Promise<void> {
  const customers = await listCustomers(organizationId);

  const [owed, known] = await Promise.all([
    listOwed(customers),
    db.query.brandUnpaidInvoices.findMany({
      columns: { stripeInvoiceId: true },
      where: { period: { organizationId } },
    }),
  ]);

  const ids = [
    ...owed.map(({ id }) => id),
    ...known.flatMap(({ stripeInvoiceId }) => stripeInvoiceId ?? []),
  ];

  await inTurn(new Set(ids), noteInvoice);
}
