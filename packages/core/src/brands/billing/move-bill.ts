import "server-only";
import { type TransactionClient, found } from "@zoonk/db";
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

  const { stripeCustomerId } = await tx.orm.public.Organization.where({ id: from })
    .select("stripeCustomerId")
    .firstOrThrow();

  await found(tx.orm.public.Organization.where({ id: from }).updateAll({ stripeCustomerId: null }));
  await found(tx.orm.public.Organization.where({ id: to }).updateAll({ stripeCustomerId }));

  const { BrandCharge, BrandHold, BrandPeriod } = tx.orm.public;
  await BrandHold.where({ organizationId: from }).updateAndCount({ organizationId: to });
  await BrandCharge.where({ organizationId: from }).updateAndCount({ organizationId: to });
  await BrandPeriod.where({ organizationId: from }).updateAndCount({ organizationId: to });

  // Closed, so work still running for the last team is on nobody's bill.
  const now = new Date();

  await tx.orm.public.BrandPeriod.where({ closedAt: null, organizationId: to }).updateAndCount({
    closedAt: now,
    reservedMicros: 0n,
  });

  await tx.orm.public.BrandHold.where({ organizationId: to, settledAt: null }).updateAndCount({
    settledAt: now,
  });

  await found(
    tx.orm.public.BrandSite.where({ organizationId: from }).updateAll({
      monthlyLimitMicros: null,
      paysJobPrep: false,
    }),
  );

  const plans = await tx.orm.public.Subscription.where({
    plan: COMPANY_PLAN.name,
    provider: "stripe",
    referenceId: from,
  }).updateAll({ referenceId: to });

  return plans.some((plan) => plan.endedAt === null);
}
