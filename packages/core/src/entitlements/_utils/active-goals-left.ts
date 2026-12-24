import {
  type IdValue,
  type TransactionClient,
  and,
  isGivenId,
  param,
  preparedRead,
  prisma,
} from "@zoonk/db";
import { type EntitlementTier } from "../contract";
import { getActiveGoalLimit } from "../limits";

/** The goals this company paid to start, or any company with no `sponsorId`. */
const readSponsoredGoals = preparedRead(
  { sponsorId: param.uuidOrNull, userId: param.uuid },
  (values) =>
    prisma.orm.public.UsageRecord.where({ kind: "goal", userId: values.userId })
      .where((row, tools) =>
        and(
          isGivenId(tools, row.sponsorOrganizationId, values.sponsorId),
          row.sponsorOrganizationId.isNotNull(),
        ),
      )
      .select("targetId")
      .prepared.all(),
);

const activeGoalsOf = (userId: IdValue) =>
  prisma.orm.public.Goal.where({ status: "active", userId }).where((row) =>
    row.kind.neq("explain"),
  );

const countGoalsAmong = preparedRead({ goalIds: param.uuids, userId: param.uuid }, (values) =>
  activeGoalsOf(values.userId)
    .where((row) => row.id.in(values.goalIds))
    .prepared.aggregate((goals) => ({ count: goals.count() })),
);

const countGoalsExcept = preparedRead({ goalIds: param.uuids, userId: param.uuid }, (values) =>
  activeGoalsOf(values.userId)
    .where((row) => row.id.notIn(values.goalIds))
    .prepared.aggregate((goals) => ({ count: goals.count() })),
);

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
  // The goals a company paid to start never take one of the learner's own places.
  const rows = await readSponsoredGoals({ sponsorId, userId }, db);
  const sponsored = rows.map(({ targetId }) => targetId);

  const { count } = sponsorId
    ? await countGoalsAmong({ goalIds: sponsored.filter((id) => id !== exceptGoalId), userId }, db)
    : await countGoalsExcept(
        { goalIds: [...sponsored, ...(exceptGoalId ? [exceptGoalId] : [])], userId },
        db,
      );

  return count;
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
