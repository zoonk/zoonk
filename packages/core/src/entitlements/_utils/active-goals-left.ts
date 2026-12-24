import { type TransactionClient, and, countRows, prisma } from "@zoonk/db";
import { type EntitlementTier } from "../contract";
import { getActiveGoalLimit } from "../limits";

/** The ids of the goals a company paid to start, which never take one of the learner's own places. */
async function listSponsoredGoalIds(
  db: TransactionClient,
  { sponsorId, userId }: { sponsorId: string | null; userId: string },
): Promise<string[]> {
  const rows = await db.orm.public.UsageRecord.where({ kind: "goal", userId })
    .where((row) =>
      sponsorId ? row.sponsorOrganizationId.eq(sponsorId) : row.sponsorOrganizationId.isNotNull(),
    )
    .select("targetId")
    .all();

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
  const start = await db.orm.public.UsageRecord.where({ kind: "goal", targetId: goalId, userId })
    .select("sponsorOrganizationId")
    .first();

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

  return countRows(
    db.orm.public.Goal.where({ status: "active", userId })
      .where((row) =>
        and(row.kind.neq("explain"), sponsorId ? row.id.in(sponsored) : row.id.notIn(sponsored)),
      )
      .with((goals) => exceptGoalId && goals.where((row) => row.id.neq(exceptGoalId))),
  );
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
