import "server-only";
import { db, desc, matching, tables } from "@zoonk/db";
import { findSubscribedBrands } from "../sites/subscription";
import { readAiPrice } from "./_utils/ai-price";
import { listBillTerms } from "./_utils/bill-terms";
import { listHeld } from "./_utils/held";
import { getRoom } from "./_utils/period";

const UNUSED = { settledMicros: 0n, usdRate: null };

/**
 * Which of these companies pay and have no room for a new lesson, so nothing they start or cause
 * begins until they raise the limit or the next month opens.
 */
export async function findFullCompanies(organizationIds: readonly string[]): Promise<Set<string>> {
  if (organizationIds.length === 0 || readAiPrice() === null) {
    return new Set();
  }

  const [terms, subscribed, held, periods] = await Promise.all([
    listBillTerms(db, organizationIds),
    findSubscribedBrands(organizationIds),
    listHeld(db, organizationIds),
    db
      .selectDistinctOn([tables.brandPeriods.organizationId])
      .from(tables.brandPeriods)
      .where(
        matching.brandPeriods({
          closedAt: { isNull: true },
          organizationId: { in: [...organizationIds] },
        }),
      )
      .orderBy(
        tables.brandPeriods.organizationId,
        desc(tables.brandPeriods.startsAt),
        desc(tables.brandPeriods.id),
      ),
  ]);

  const running = new Map(periods.map((period) => [period.organizationId, period]));

  const full = [...terms].filter(([organizationId, own]) => {
    const room = getRoom({
      held: held.filter((one) => one.organizationId === organizationId),
      period: running.get(organizationId) ?? UNUSED,
      terms: own,
    });

    return subscribed.has(organizationId) && room !== null && room < own.startMicros;
  });

  return new Set(full.map(([organizationId]) => organizationId));
}

export async function isCompanyFull(organizationId: string): Promise<boolean> {
  const full = await findFullCompanies([organizationId]);
  return full.has(organizationId);
}
