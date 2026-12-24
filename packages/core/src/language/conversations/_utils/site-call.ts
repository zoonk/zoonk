import "server-only";
import { and, prisma } from "@zoonk/db";
import { findActiveGoalId } from "../../../goals/_utils/goal-view";
import { type CallSource } from "../call-page-contract";

/** Tie a call without an explicit goal to the goal selected on this site. */
export async function scopeCall<T extends CallSource>({
  source,
  organizationId,
  userId,
}: {
  source: T;
  organizationId?: string;
  userId: string;
}): Promise<T | null> {
  if (!organizationId) {
    return source;
  }

  if (source.kind === "checkpoint") {
    if (!source.blockId) {
      return null;
    }

    const block = await prisma.orm.public.StudySessionBlock.where({ id: source.blockId })
      .where((row) =>
        row.session.some((session) =>
          and(session.goal.some({ organizationId }), session.userId.eq(userId)),
        ),
      )
      .select("id")
      .first();

    return block ? source : null;
  }

  const goalId =
    source.goalId ?? (await findActiveGoalId(userId, undefined, prisma, organizationId));

  if (!goalId) {
    return null;
  }

  const owned = await prisma.orm.public.Goal.where({ id: goalId, organizationId, userId })
    .select("id")
    .first();

  return owned ? { ...source, goalId } : null;
}
