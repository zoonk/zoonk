import "server-only";
import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { COMPANY_PLAN } from "./_utils/company-plan";
import { lockBill } from "./_utils/lock-bill";

/**
 * In the write that gives a page to someone else: its Stripe customer, plan, months and holds move
 * to the hidden company `to`, so the page starts without a plan or anything the last team chose to
 * pay for. `endPlanOfLostPage` then ends the plan in Stripe. True when one was running.
 */
export async function moveBill(
  tx: TransactionClient,
  { from, to }: { from: string; to: string },
): Promise<boolean> {
  await lockBill(tx, from);

  const { stripeCustomerId } = foundRow(
    await tx.query.organizations.findFirst({
      columns: { stripeCustomerId: true },
      where: { id: from },
    }),
  );

  const moved = { organizationId: to };

  foundRow(
    await tx
      .update(tables.organizations)
      .set({ stripeCustomerId: null })
      .where(eq(tables.organizations.id, from))
      .returning({ id: tables.organizations.id }),
  );

  foundRow(
    await tx
      .update(tables.organizations)
      .set({ stripeCustomerId })
      .where(eq(tables.organizations.id, to))
      .returning({ id: tables.organizations.id }),
  );

  await tx.update(tables.brandHolds).set(moved).where(eq(tables.brandHolds.organizationId, from));

  await tx
    .update(tables.brandCharges)
    .set(moved)
    .where(eq(tables.brandCharges.organizationId, from));

  await tx
    .update(tables.brandPeriods)
    .set(moved)
    .where(eq(tables.brandPeriods.organizationId, from));

  // Closed, so work still running for the last team is on nobody's bill.
  const now = new Date();

  await tx
    .update(tables.brandPeriods)
    .set({ closedAt: now, reservedMicros: 0n })
    .where(matching.brandPeriods({ closedAt: { isNull: true }, organizationId: to }));

  await tx
    .update(tables.brandHolds)
    .set({ settledAt: now })
    .where(matching.brandHolds({ organizationId: to, settledAt: { isNull: true } }));

  foundRow(
    await tx
      .update(tables.brandSites)
      .set({ monthlyLimitMicros: null, paysJobPrep: false })
      .where(eq(tables.brandSites.organizationId, from))
      .returning({ id: tables.brandSites.id }),
  );

  const plans = await tx
    .update(tables.subscriptions)
    .set({ referenceId: to })
    .where(
      matching.subscriptions({ plan: COMPANY_PLAN.name, provider: "stripe", referenceId: from }),
    )
    .returning();

  return plans.some((plan) => plan.endedAt === null);
}
