import { type TransactionClient, sql } from "@zoonk/db";
import { getUsagePeriodStarts } from "./usage-periods";

type Spend = {
  costMicros: number;
  now: Date;
  organizationId: string;
  transaction: TransactionClient;
};

/** Takes from what guests of one company may cost Zoonk that day. False, and nothing taken, when it doesn't fit. */
export async function claimCompanyDay({
  budgetMicros,
  costMicros,
  now,
  organizationId,
  transaction,
}: Spend & { budgetMicros: number }): Promise<boolean> {
  if (costMicros > budgetMicros) {
    return false;
  }

  // One statement, so two guests can't both take the last of the day.
  const spent = (
    await transaction.execute<{ spent_micros: number }>(sql`
    INSERT INTO brand_guest_spend_days (organization_id, day, spent_micros)
    VALUES (${organizationId}::uuid, ${getUsagePeriodStarts(now).day}::date, ${costMicros})
    ON CONFLICT (organization_id, day) DO UPDATE
      SET spent_micros = brand_guest_spend_days.spent_micros + EXCLUDED.spent_micros
      WHERE brand_guest_spend_days.spent_micros + EXCLUDED.spent_micros <= ${budgetMicros}
    RETURNING spent_micros
  `)
  ).rows;

  return spent.length > 0;
}

export async function refundCompanyDay({
  costMicros,
  now,
  organizationId,
  transaction,
}: Spend): Promise<void> {
  await transaction.execute(sql`
    UPDATE brand_guest_spend_days
    SET spent_micros = GREATEST(0, spent_micros - ${costMicros})
    WHERE organization_id = ${organizationId}::uuid AND day = ${getUsagePeriodStarts(now).day}::date
  `);
}
