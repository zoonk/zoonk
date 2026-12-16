import { type TransactionClient, prisma, sql } from "@zoonk/db";
import { cacheLife } from "next/cache";
import { readFlag } from "../../flags/read-flag";
import { GUEST_DAILY_SPEND_BUDGET_MICROS } from "../limits";
import { getUsagePeriodStarts } from "./usage-periods";

const ALERT_SHARE = 0.8;
const MICROS_PER_USD = 1_000_000;

/** One shared copy for the claims and the offers, so a guest is rarely shown a start the claim refuses. */
async function readGuestBudgetMicros(): Promise<number> {
  "use cache";
  // A raised budget should let guests back in within minutes.
  cacheLife("minutes");

  const budgetUsd = await readFlag(
    "guest-daily-budget-usd",
    GUEST_DAILY_SPEND_BUDGET_MICROS / MICROS_PER_USD,
  );

  return budgetUsd * MICROS_PER_USD;
}

function crossesGuestAlert({
  budgetMicros,
  costMicros,
  spentMicros,
}: {
  budgetMicros: number;
  costMicros: number;
  spentMicros: number;
}): boolean {
  const alertMicros = Math.floor(budgetMicros * ALERT_SHARE);
  return spentMicros >= alertMicros && spentMicros - costMicros < alertMicros;
}

/** GET-only: what all guests can still spend today. Takes nothing from it. */
export async function readGuestMicrosLeft(now: Date): Promise<number> {
  const [budgetMicros, today] = await Promise.all([
    readGuestBudgetMicros(),
    prisma.guestSpendDay.findUnique({
      select: { spentMicros: true },
      where: { day: getUsagePeriodStarts(now).day },
    }),
  ]);

  return budgetMicros - (today?.spentMicros ?? 0);
}

export async function claimGuestSpend({
  costMicros,
  now,
  transaction,
}: {
  costMicros: number;
  now: Date;
  transaction: TransactionClient;
}): Promise<boolean> {
  const budgetMicros = await readGuestBudgetMicros();

  if (costMicros > budgetMicros) {
    return false;
  }

  const day = getUsagePeriodStarts(now).day;

  // Checked and taken in one statement, so two guests can't both take the last of the day.
  const [spent] = await transaction.$queryRaw<{ spentMicros: number }[]>(sql`
    INSERT INTO guest_spend_days (day, spent_micros)
    VALUES (${day}::date, ${costMicros})
    ON CONFLICT (day) DO UPDATE
      SET spent_micros = guest_spend_days.spent_micros + EXCLUDED.spent_micros
      WHERE guest_spend_days.spent_micros + EXCLUDED.spent_micros <= ${budgetMicros}
    RETURNING spent_micros AS "spentMicros"
  `);

  if (!spent) {
    return false;
  }

  if (crossesGuestAlert({ budgetMicros, costMicros, spentMicros: spent.spentMicros })) {
    const { captureMessage } = await import("@sentry/nextjs");

    captureMessage("Guests passed the alert line of today's AI budget", {
      extra: { budgetMicros, spentMicros: spent.spentMicros },
      level: "warning",
    });
  }

  return true;
}

export async function refundGuestSpend({
  costMicros,
  now,
  transaction,
}: {
  costMicros: number;
  now: Date;
  transaction: TransactionClient;
}): Promise<void> {
  const day = getUsagePeriodStarts(now).day;

  await transaction.$executeRaw(sql`
    UPDATE guest_spend_days
    SET spent_micros = GREATEST(0, spent_micros - ${costMicros})
    WHERE day = ${day}::date
  `);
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

  return !user?.isAnonymous || claimGuestSpend({ costMicros, now: new Date(), transaction });
}
