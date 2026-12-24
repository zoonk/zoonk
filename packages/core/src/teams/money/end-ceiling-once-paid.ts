import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { prisma } from "@zoonk/db";
import { readBillTerms } from "../../brands/billing/_utils/bill-terms";
import { endAiCeiling } from "./_utils/ai-ceiling";

const INVOICES_READ = 100;

/**
 * Our ceiling on a company's AI ends with the first bill its card paid. A checkout charges nothing, so an invoice
 * of zero proves nothing. Every event of Stripe's and the hourly run ask, so a missed one is only late.
 */
export async function endCeilingOncePaid({
  customerId,
  organizationId,
}: {
  customerId: string;
  organizationId: string;
}): Promise<void> {
  const [{ ceiling }, billed] = await Promise.all([
    readBillTerms(prisma, organizationId),
    prisma.brandPeriod.count({ where: { billedAt: { not: null }, organizationId } }),
  ]);

  if (!ceiling || billed === 0) {
    return;
  }

  const invoices = await stripeClient.invoices
    .list({ customer: customerId, status: "paid" })
    .autoPagingToArray({ limit: INVOICES_READ });

  if (invoices.some(({ amount_paid: paid, status }) => status === "paid" && paid > 0)) {
    await endAiCeiling(prisma, { now: new Date(), organizationId });
  }
}
