import "server-only";
import { type BrandPeriod, type TransactionClient } from "@zoonk/db";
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

  const period = await tx.brandPeriod.upsert({
    create: { endsAt, organizationId, startsAt },
    update: {},
    where: { organizationStart: { organizationId, startsAt } },
  });

  return period.closedAt ? null : period;
}

export async function readLimit(
  tx: TransactionClient,
  organizationId: string,
): Promise<bigint | null> {
  const site = await tx.brandSite.findUnique({
    select: { monthlyLimitMicros: true },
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
