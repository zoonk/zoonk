import { type TransactionClient, prisma } from "@zoonk/db";
import { type EntitlementTier } from "../contract";
import { getActiveGoalLimit } from "../limits";

/** The ids of the goals a company paid to start, which never take one of the learner's own places. */
async function listSponsoredGoalIds(
  db: TransactionClient,
  { sponsorId, userId }: { sponsorId: string | null; userId: string },
): Promise<string[]> {
  const rows = await db.usageRecord.findMany({
    select: { targetId: true },
    where: { kind: "goal", sponsorOrganizationId: sponsorId ?? { not: null }, userId },
  });

  return rows.map(({ targetId }) => targetId);
}

/** A goal a company paid to start takes none of the learner's own places, paused or not. */
export async function isSponsoredGoal({
  db = prisma,
  goalId,
  userId,
}: {
  db?: TransactionClient;
  goalId: string;
  userId: string;
}): Promise<boolean> {
  const start = await db.usageRecord.findUnique({
    select: { sponsorOrganizationId: true },
    where: { userUsageTarget: { kind: "goal", targetId: goalId, userId } },
  });

  return Boolean(start?.sponsorOrganizationId);
}

export async function countActiveGoals({
  db = prisma,
  exceptGoalId,
  sponsorId = null,
  userId,
}: {
  db?: TransactionClient;
  exceptGoalId?: string;
  sponsorId?: string | null;
  userId: string;
}): Promise<number> {
  const sponsored = await listSponsoredGoalIds(db, { sponsorId, userId });

  return db.goal.count({
    where: {
      AND: [
        { id: sponsorId ? { in: sponsored } : { notIn: sponsored } },
        ...(exceptGoalId ? [{ id: { not: exceptGoalId } }] : []),
      ],
      kind: { not: "explain" },
      status: "active",
      userId,
    },
  });
}

/** Null when the plan has no cap. */
export function getActiveGoalsLeft({
  active,
  tier,
}: {
  active: number;
  tier: EntitlementTier;
}): number | null {
  const limit = getActiveGoalLimit(tier);
  return limit === null ? null : Math.max(0, limit - active);
}

/** Uncached, so a write's recount under its lock is current. */
export async function countActiveGoalsLeft({
  db = prisma,
  exceptGoalId,
  tier,
  userId,
}: {
  db?: TransactionClient;
  exceptGoalId?: string;
  tier: EntitlementTier;
  userId: string;
}): Promise<number | null> {
  if (getActiveGoalLimit(tier) === null) {
    return null;
  }

  const active = await countActiveGoals({ db, exceptGoalId, userId });
  return getActiveGoalsLeft({ active, tier });
}
