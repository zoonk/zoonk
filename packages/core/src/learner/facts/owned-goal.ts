import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
} from "../../cache/tags";
import { type LearnerSession, getLearnerSession } from "../../users/get-session";

export type GoalSession = {
  site: LearnerSession["site"];
  user: Pick<LearnerSession["user"], "id">;
};
export function readOwnedGoal(session: GoalSession, goalId: string) {
  return readGoal(session.user.id, goalId, session.site?.organizationId);
}

export async function readAdmittedGoal(userId: string, goalId: string) {
  const session = await getLearnerSession();
  return session?.user.id === userId ? readOwnedGoal(session, goalId) : null;
}

async function readGoal(userId: string, goalId: string, organizationId?: string) {
  "use cache: private";

  cacheTag(
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
  );

  return prisma.orm.public.Goal.where({ id: goalId, userId })
    .with((query) => organizationId !== undefined && query.where({ organizationId }))
    .first();
}
