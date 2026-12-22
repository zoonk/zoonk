import { type TransactionClient, prisma, sql } from "@zoonk/db";
import { GUEST_DAILY_SPEND_BUDGET_MICROS } from "../limits";
import { claimSiteGuestSpend, readSiteGuestLeft, refundSiteGuestSpend } from "./site-guest-spend";
import { getUsagePeriodStarts } from "./usage-periods";

const ALERT_SHARE = 0.8;

const ALERT_MICROS = Math.floor(GUEST_DAILY_SPEND_BUDGET_MICROS * ALERT_SHARE);

function crossesGuestAlert({
  costMicros,
  spentMicros,
}: {
  costMicros: number;
  spentMicros: number;
}): boolean {
  return spentMicros >= ALERT_MICROS && spentMicros - costMicros < ALERT_MICROS;
}

/**
 * Whether a guest's cost fits what all guests have left today: the one rule the claim enforces and
 * the offers read, so a guest is never shown a start the claim would refuse.
 */
export function fitsGuestSpend({
  costMicros,
  spentMicros,
}: {
  costMicros: number;
  spentMicros: number;
}): boolean {
  return spentMicros + costMicros <= GUEST_DAILY_SPEND_BUDGET_MICROS;
}

/**
 * GET-only: what all guests spent today, or on a company's site what they spent of its day as a part
 * of zoonk.com's. Takes nothing from it.
 */
export async function readGuestSpentMicros(
  now: Date,
  organizationId?: string | null,
): Promise<number> {
  if (organizationId) {
    const left = await readSiteGuestLeft({ now, organizationId });
    return GUEST_DAILY_SPEND_BUDGET_MICROS - left;
  }

  const today = await prisma.guestSpendDay.findUnique({
    select: { spentMicros: true },
    where: { day: getUsagePeriodStarts(now).day },
  });

  return today?.spentMicros ?? 0;
}

/** On a company's site, guests share that company's day instead of zoonk.com's. */
export async function claimGuestSpend({
  costMicros,
  now,
  organizationId,
  transaction,
}: {
  costMicros: number;
  now: Date;
  organizationId?: string | null;
  transaction: TransactionClient;
}): Promise<boolean> {
  if (organizationId) {
    return claimSiteGuestSpend({ costMicros, now, organizationId, transaction });
  }

  if (!fitsGuestSpend({ costMicros, spentMicros: 0 })) {
    return false;
  }

  const day = getUsagePeriodStarts(now).day;

  // `fitsGuestSpend` in one statement, so two guests can't both take the last of the day.
  const [spent] = await transaction.$queryRaw<{ spentMicros: number }[]>(sql`
    INSERT INTO guest_spend_days (day, spent_micros)
    VALUES (${day}::date, ${costMicros})
    ON CONFLICT (day) DO UPDATE
      SET spent_micros = guest_spend_days.spent_micros + EXCLUDED.spent_micros
      WHERE guest_spend_days.spent_micros + EXCLUDED.spent_micros <= ${GUEST_DAILY_SPEND_BUDGET_MICROS}
    RETURNING spent_micros AS "spentMicros"
  `);

  if (!spent) {
    return false;
  }

  if (crossesGuestAlert({ costMicros, spentMicros: spent.spentMicros })) {
    const { captureMessage } = await import("@sentry/nextjs");

    captureMessage("Guests passed the alert line of today's AI budget", {
      extra: { budgetMicros: GUEST_DAILY_SPEND_BUDGET_MICROS, spentMicros: spent.spentMicros },
      level: "warning",
    });
  }

  return true;
}

export async function refundGuestSpend({
  costMicros,
  now,
  organizationId,
  transaction,
}: {
  costMicros: number;
  now: Date;
  organizationId?: string | null;
  transaction: TransactionClient;
}): Promise<void> {
  if (organizationId) {
    return refundSiteGuestSpend({ costMicros, now, organizationId, transaction });
  }

  const day = getUsagePeriodStarts(now).day;

  await transaction.$executeRaw(sql`
    UPDATE guest_spend_days
    SET spent_micros = GREATEST(0, spent_micros - ${costMicros})
    WHERE day = ${day}::date
  `);
}

/** A guest has one goal, so where it started is whose guest they are: a company's, or zoonk.com's. */
export async function findGuestHome(
  transaction: TransactionClient,
  userId: string,
): Promise<string | null> {
  const goal = await transaction.goal.findFirst({
    orderBy: { createdAt: "desc" },
    select: { organizationId: true },
    where: { userId },
  });

  return goal?.organizationId ?? null;
}

/**
 * For a call that a feature's own cap admits in the caller's transaction, such as a grade: a
 * guest's also takes from the day all guests share. False means the guest must sign up.
 */
export async function claimGuestShare({
  costMicros,
  transaction,
  userId,
}: {
  costMicros: number;
  transaction: TransactionClient;
  userId: string;
}): Promise<boolean> {
  const user = await transaction.user.findUnique({
    select: { isAnonymous: true },
    where: { id: userId },
  });

  if (!user?.isAnonymous) {
    return true;
  }

  return claimGuestSpend({
    costMicros,
    now: new Date(),
    organizationId: await findGuestHome(transaction, userId),
    transaction,
  });
}
