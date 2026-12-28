import "server-only";
import { type BrandPeriod, type TransactionClient, foundRow, tables } from "@zoonk/db";
import { findBrandSubscription } from "../../sites/subscription";
import { SUBSCRIPTION_MICROS } from "./bill-amounts";

/** The bill new work goes on: the live subscription's period, made the first time it's needed. */
export async function openPeriod(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<BrandPeriod | null> {
  const subscription = await findBrandSubscription({ db: tx, now, organizationId });

  if (!subscription?.periodStart || !subscription.periodEnd) {
    return null;
  }

  const { periodEnd: endsAt, periodStart: startsAt } = subscription;

  const [made] = await tx
    .insert(tables.brandPeriods)
    .values({ endsAt, organizationId, startsAt, subscriptionId: subscription.id })
    .onConflictDoNothing({
      target: [tables.brandPeriods.subscriptionId, tables.brandPeriods.startsAt],
    })
    .returning();

  const period =
    made ??
    foundRow(
      await tx.query.brandPeriods.findFirst({
        where: { startsAt: { eq: startsAt }, subscriptionId: subscription.id },
      }),
    );

  return period.closedAt ? null : period;
}

/**
 * Where work a closed bill admitted goes: the next bill of the same plan. Null once that plan has
 * none, even when the company took a new plan since, so the rest of the work is ours.
 */
export async function findNextPeriod(
  tx: TransactionClient,
  { now, period }: { now: Date; period: BrandPeriod },
): Promise<BrandPeriod | null> {
  const next = await openPeriod(tx, { now, organizationId: period.organizationId });
  return next?.subscriptionId === period.subscriptionId ? next : null;
}

/** What the month's plan pays for a dollar of our AI, in micros. Null until Stripe was asked for it. */
export async function readAiPrice(
  tx: TransactionClient,
  { subscriptionId }: Pick<BrandPeriod, "subscriptionId">,
): Promise<number | null> {
  const plan = foundRow(
    await tx.query.subscriptions.findFirst({
      columns: { aiPriceMicros: true },
      where: { id: subscriptionId },
    }),
  );

  return plan.aiPriceMicros;
}

export async function readLimit(
  tx: TransactionClient,
  organizationId: string,
): Promise<bigint | null> {
  const site = await tx.query.brandSites.findFirst({
    columns: { monthlyLimitMicros: true },
    where: { organizationId },
  });

  return site?.monthlyLimitMicros ?? null;
}

type Spent = Pick<BrandPeriod, "reservedMicros" | "settledMicros">;

/** What the limit leaves for new work, the subscription included; null without a limit. */
export function getRoom({ limit, period }: { limit: bigint | null; period: Spent }): bigint | null {
  return limit === null
    ? null
    : limit - SUBSCRIPTION_MICROS - period.settledMicros - period.reservedMicros;
}
