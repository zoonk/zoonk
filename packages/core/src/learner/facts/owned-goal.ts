import "server-only";
import { isGivenId, param, preparedRead, prisma } from "@zoonk/db";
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

const readGoalRow = preparedRead(
  { goalId: param.uuid, organizationId: param.uuidOrNull, userId: param.uuid },
  (values) =>
    prisma.orm.public.Goal.where({ id: values.goalId, userId: values.userId })
      .where((goal, tools) => isGivenId(tools, goal.organizationId, values.organizationId))
      .prepared.first(),
);

async function readGoal(userId: string, goalId: string, organizationId?: string) {
  "use cache: private";

  cacheTag(
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
  );

  return readGoalRow({ goalId, organizationId: organizationId ?? null, userId });
}
