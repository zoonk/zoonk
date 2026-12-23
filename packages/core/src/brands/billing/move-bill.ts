import "server-only";
import { type TransactionClient } from "@zoonk/db";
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

  const { stripeCustomerId } = await tx.organization.findUniqueOrThrow({
    select: { stripeCustomerId: true },
    where: { id: from },
  });

  const move = { data: { organizationId: to }, where: { organizationId: from } };

  await tx.organization.update({ data: { stripeCustomerId: null }, where: { id: from } });
  await tx.organization.update({ data: { stripeCustomerId }, where: { id: to } });
  await tx.brandHold.updateMany(move);
  await tx.brandCharge.updateMany(move);
  await tx.brandPeriod.updateMany(move);

  // Closed, so work still running for the last team is on nobody's bill.
  const now = new Date();

  await tx.brandPeriod.updateMany({
    data: { closedAt: now, reservedMicros: 0 },
    where: { closedAt: null, organizationId: to },
  });

  await tx.brandHold.updateMany({
    data: { settledAt: now },
    where: { organizationId: to, settledAt: null },
  });

  await tx.brandSite.update({
    data: { monthlyLimitMicros: null, paysJobPrep: false },
    where: { organizationId: from },
  });

  const plans = await tx.subscription.updateManyAndReturn({
    data: { referenceId: to },
    where: { plan: COMPANY_PLAN.name, provider: "stripe", referenceId: from },
  });

  return plans.some((plan) => plan.endedAt === null);
}
