import "server-only";
import { and, prisma } from "@zoonk/db";
import { findSubscribedBrands } from "../sites/subscription";
import { readAiPrice } from "./_utils/ai-price";
import { NEW_LESSON_MICROS } from "./_utils/bill-amounts";
import { getRoom } from "./_utils/period";

const UNUSED = { reservedMicros: 0n, settledMicros: 0n };

/**
 * Which of these companies pay and have no room for a new lesson, so nothing they start or cause
 * begins until they raise the limit or the next month opens.
 */
export async function findFullCompanies(organizationIds: readonly string[]): Promise<Set<string>> {
  if (organizationIds.length === 0 || readAiPrice() === null) {
    return new Set();
  }

  const [limited, subscribed, periods] = await Promise.all([
    prisma.orm.public.BrandSite.where((row) =>
      and(row.monthlyLimitMicros.isNotNull(), row.organizationId.in([...organizationIds])),
    )
      .select("monthlyLimitMicros", "organizationId")
      .all(),
    findSubscribedBrands(organizationIds),
    prisma.orm.public.BrandPeriod.where({ closedAt: null })
      .where((period) => period.organizationId.in(organizationIds))
      .orderBy([(period) => period.organizationId.asc(), (period) => period.startsAt.desc()])
      .distinctOn("organizationId")
      .all(),
  ]);

  const running = new Map(periods.map((period) => [period.organizationId, period]));

  const full = limited.filter(({ monthlyLimitMicros: limit, organizationId }) => {
    const room = getRoom({ limit, period: running.get(organizationId) ?? UNUSED });
    return subscribed.has(organizationId) && room !== null && room < NEW_LESSON_MICROS;
  });

  return new Set(full.map(({ organizationId }) => organizationId));
}

/** Whether this company's own work waits for room under its limit. */
export async function isCompanyFull(organizationId: string): Promise<boolean> {
  const full = await findFullCompanies([organizationId]);
  return full.has(organizationId);
}
