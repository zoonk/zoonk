import { type TransactionClient, executeSql, prisma, queryRows, sql } from "@zoonk/db";
import { GUEST_DAILY_SPEND_BUDGET_MICROS } from "../limits";
import { getUsagePeriodStarts } from "./usage-periods";

const UNPAID_PAGES_DAY_MICROS = 50_000_000;

const ALERT_SHARE = 0.8;

/**
 * The days guests share: everyone's on zoonk.com, and everyone's on the pages of companies that
 * don't pay. They're apart, so spending one never stops the other.
 */
const POOLS = {
  unpaidPages: {
    budget: UNPAID_PAGES_DAY_MICROS,
    message: "Guests on unpaid company pages passed the alert line of today's AI budget",
    table: sql`brand_guest_shared_days`,
  },
  zoonk: {
    budget: GUEST_DAILY_SPEND_BUDGET_MICROS,
    message: "Guests passed the alert line of today's AI budget",
    table: sql`guest_spend_days`,
  },
} as const;

type GuestPool = keyof typeof POOLS;

type SharedSpend = {
  costMicros: number;
  now: Date;
  pool: GuestPool;
  transaction: TransactionClient;
};

export async function readSharedDayLeft({
  now,
  pool,
}: Pick<SharedSpend, "now" | "pool">): Promise<number> {
  const { day } = getUsagePeriodStarts(now);
  const { BrandGuestSharedDay, GuestSpendDay } = prisma.orm.public;

  const today =
    pool === "zoonk"
      ? await GuestSpendDay.where({ day }).select("spentMicros").first()
      : await BrandGuestSharedDay.where({ day }).select("spentMicros").first();

  return Math.max(0, POOLS[pool].budget - (today?.spentMicros ?? 0));
}

export async function claimSharedDay({
  costMicros,
  now,
  pool,
  transaction,
}: SharedSpend): Promise<boolean> {
  const { budget, message, table } = POOLS[pool];

  if (costMicros > budget) {
    return false;
  }

  // One statement, so two guests can't both take the last of the day.
  const [spent] = await queryRows(
    sql`
    INSERT INTO ${table} (day, spent_micros)
    VALUES (${getUsagePeriodStarts(now).day}::date, ${costMicros})
    ON CONFLICT (day) DO UPDATE
      SET spent_micros = ${table}.spent_micros + EXCLUDED.spent_micros
      WHERE ${table}.spent_micros + EXCLUDED.spent_micros <= ${budget}
    RETURNING spent_micros AS "spentMicros"
  `,
    { spentMicros: "pg/int4@1" },
    transaction,
  );

  if (!spent) {
    return false;
  }

  const alert = Math.floor(budget * ALERT_SHARE);

  if (spent.spentMicros >= alert && spent.spentMicros - costMicros < alert) {
    const { captureMessage } = await import("@sentry/nextjs");

    captureMessage(message, {
      extra: { budgetMicros: budget, spentMicros: spent.spentMicros },
      level: "warning",
    });
  }

  return true;
}

export async function refundSharedDay({
  costMicros,
  now,
  pool,
  transaction,
}: SharedSpend): Promise<void> {
  await executeSql(
    sql`
    UPDATE ${POOLS[pool].table}
    SET spent_micros = GREATEST(0, spent_micros - ${costMicros})
    WHERE day = ${getUsagePeriodStarts(now).day}::date
  `,
    transaction,
  );
}
