import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { type Filter, type TransactionClient, db, matching, tables } from "@zoonk/db";
import { getStripeId } from "./_utils/stripe-id";
import type Stripe from "stripe";

const INVOICES_READ = 100;

/** Stripe tries a card for two weeks, then leaves the invoice as it is, and nobody else would tell us. */
function isUnpaid({ attempt_count: attempts, status }: Stripe.Invoice): boolean {
  return attempts > 0 && (status === "open" || status === "uncollectible");
}

/** The months on it, which an invoice of a renewal says on its lines. */
function listPeriodIds({ lines }: Stripe.Invoice): string[] {
  const ids = lines.data.flatMap(({ metadata }) => metadata.periodId ?? []);
  return [...new Set(ids)];
}

async function writeUnpaid(
  tx: TransactionClient,
  { organizationId, unpaid }: { organizationId: string; unpaid: Stripe.Invoice },
): Promise<void> {
  const where = {
    id: { in: listPeriodIds(unpaid) },
    organizationId,
  } satisfies Filter<"brandPeriods">;

  await (isUnpaid(unpaid)
    ? tx
        .update(tables.brandPeriods)
        .set({ unpaidSince: new Date() })
        .where(matching.brandPeriods({ ...where, unpaidSince: { isNull: true } }))
    : tx
        .update(tables.brandPeriods)
        .set({ unpaidSince: null })
        .where(matching.brandPeriods(where)));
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

  await writeUnpaid(db, { organizationId: company.id, unpaid: invoice });
  return company.id;
}

/** Whether what a card refused was paid since, also when we missed the news or our team settled it in Stripe. */
export async function checkUnpaid({
  customer,
  organizationId,
}: {
  customer: string;
  organizationId: string;
}): Promise<void> {
  const unpaid = await db.query.brandPeriods.findMany({
    columns: { id: true },
    where: { organizationId, unpaidSince: { isNotNull: true } },
  });

  if (unpaid.length === 0) {
    return;
  }

  const ids = new Set(unpaid.map(({ id }) => id));

  const invoices = await stripeClient.invoices
    .list({ customer })
    .autoPagingToArray({ limit: INVOICES_READ });

  const theirs = invoices.filter((invoice) => listPeriodIds(invoice).some((id) => ids.has(id)));

  await Promise.all(theirs.map((one) => writeUnpaid(db, { organizationId, unpaid: one })));
}
