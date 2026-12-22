import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { findSubscribedBrands } from "../sites/subscription";
import { readAiPrice } from "./_utils/ai-price";
import { NEW_LESSON_MICROS } from "./_utils/bill-amounts";
import { getRoom } from "./_utils/period";

/** The room a company's running bill has now, as no hold is taken; null without a limit. */
async function readRoom(
  db: TransactionClient,
  { limit, organizationId }: { limit: bigint; organizationId: string },
): Promise<bigint | null> {
  const period = await db.brandPeriod.findFirst({
    orderBy: { startsAt: "desc" },
    where: { closedAt: null, organizationId },
  });

  return getRoom({ limit, period: period ?? { reservedMicros: 0n, settledMicros: 0n } });
}

/**
 * Which of these companies pay and have no room for a new lesson, so nothing they start or cause
 * begins until they raise the limit or the next month opens.
 */
export async function findFullCompanies(organizationIds: readonly string[]): Promise<Set<string>> {
  if (organizationIds.length === 0 || readAiPrice() === null) {
    return new Set();
  }

  const [limited, subscribed] = await Promise.all([
    prisma.brandSite.findMany({
      select: { monthlyLimitMicros: true, organizationId: true },
      where: { monthlyLimitMicros: { not: null }, organizationId: { in: [...organizationIds] } },
    }),
    findSubscribedBrands(organizationIds),
  ]);

  const full = await Promise.all(
    limited.map(async ({ monthlyLimitMicros: limit, organizationId }) => {
      const room =
        limit !== null && subscribed.has(organizationId)
          ? await readRoom(prisma, { limit, organizationId })
          : null;

      return room !== null && room < NEW_LESSON_MICROS ? [organizationId] : [];
    }),
  );

  return new Set(full.flat());
}

/** Whether this company's own work waits for room under its limit. */
export async function isCompanyFull(organizationId: string): Promise<boolean> {
  const full = await findFullCompanies([organizationId]);
  return full.has(organizationId);
}
