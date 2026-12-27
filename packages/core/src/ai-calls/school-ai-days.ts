import "server-only";
import {
  type ContentPayer,
  type TransactionClient,
  db,
  eq,
  foundRow,
  matching,
  sql,
  sum,
  tables,
} from "@zoonk/db";
import { getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { type ContentLimit } from "../library/official-units/claim-writing";

const toDay = (date: Date) => parseIsoDay(getIsoDay({ now: date, timeZone: "UTC" }));

/** Its month is a calendar one, whose days are whole. */
async function readSpent(
  { opensAt, since, where: { organizationIds, payer, subscriptionId } }: ContentLimit,
  client: TransactionClient,
): Promise<number> {
  const [row] = await client
    .select({ usd: sum(tables.schoolAiDays.costUsd).mapWith(Number) })
    .from(tables.schoolAiDays)
    .where(
      matching.schoolAiDays({
        day: { ...(since && { gte: since }), ...(opensAt && { lt: opensAt }) },
        ...(organizationIds && { organizationId: { in: [...organizationIds] } }),
        ...(payer && { payer }),
        ...(subscriptionId && { planId: subscriptionId }),
      }),
    );

  return row?.usd ?? 0;
}

/** Who a school's own use of AI is counted for. */
export type AiPayment = {
  /** None for a plan that's paid: its AI is in the price, however much it uses. */
  limits: ContentLimit[];
  payer: ContentPayer;
  /** The `subscriptions` row, or the school's own id when it has no plan. */
  planId: string;
};

/** Everybody who spends from one pot takes its lock, so two never take the last of it. */
async function listFull(
  tx: TransactionClient,
  { limits, payer }: Pick<AiPayment, "limits" | "payer">,
): Promise<ContentLimit[]> {
  if (limits.length === 0) {
    return [];
  }

  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`school-ai:${payer}`}, 0))::text`,
  );

  const full: ContentLimit[] = [];

  for (const limit of limits) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    if ((await readSpent(limit, tx)) >= limit.limitUsd) {
      full.push(limit);
    }
  }

  return full;
}

/**
 * Counts what a call may cost before it's made. `dayId` is null for one that wasn't let through, since `full` has
 * nothing left.
 */
export function countSchoolAi({
  forecastUsd,
  goesOn,
  now,
  organizationId,
  payment: { limits, payer, planId },
}: {
  forecastUsd: number;
  /** Made all the same when nothing is left. */
  goesOn: boolean;
  now: Date;
  organizationId: string;
  payment: AiPayment;
}): Promise<{ dayId: string | null; full: ContentLimit[] }> {
  return db.transaction(async (tx) => {
    const full = await listFull(tx, { limits, payer });

    if (full.length > 0 && !goesOn) {
      return { dayId: null, full };
    }

    const { id: dayId } = foundRow(
      await tx
        .insert(tables.schoolAiDays)
        .values({ costUsd: forecastUsd, day: toDay(now), organizationId, payer, planId })
        .onConflictDoUpdate({
          set: { costUsd: sql`${tables.schoolAiDays.costUsd} + ${forecastUsd}` },
          target: [
            tables.schoolAiDays.organizationId,
            tables.schoolAiDays.planId,
            tables.schoolAiDays.payer,
            tables.schoolAiDays.day,
          ],
        })
        .returning({ id: tables.schoolAiDays.id }),
    );

    return { dayId, full };
  });
}

/** What it came to takes the place of what was counted. One whose server died keeps that. */
export async function settleSchoolAi({
  costUsd,
  dayId,
  forecastUsd,
}: {
  costUsd: number;
  dayId: string;
  forecastUsd: number;
}): Promise<void> {
  await db
    .update(tables.schoolAiDays)
    .set({ costUsd: sql`${tables.schoolAiDays.costUsd} + ${costUsd - forecastUsd}` })
    .where(eq(tables.schoolAiDays.id, dayId));
}
