import "server-only";
import { prisma } from "@zoonk/db";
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

    const block = await prisma.studySessionBlock.findFirst({
      select: { id: true },
      where: { id: source.blockId, session: { goal: { organizationId }, userId } },
    });

    return block ? source : null;
  }

  const goalId =
    source.goalId ?? (await findActiveGoalId(userId, undefined, prisma, organizationId));

  if (!goalId) {
    return null;
  }

  const owned = await prisma.goal.findFirst({
    select: { id: true },
    where: { id: goalId, organizationId, userId },
  });

  return owned ? { ...source, goalId } : null;
}
