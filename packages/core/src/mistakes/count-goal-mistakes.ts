import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag } from "../cache/tags";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { getScopeSkillIds } from "./_utils/mistake-scope";
import { visibleMistakeWhere } from "./_utils/visible-mistake";

async function loadGoalScope(goalId: string) {
  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  cacheTag(getLearnerModelCacheTag(owned.userId));
  const skillIds = await getScopeSkillIds({ goalId });

  return { ...owned, skillIds };
}

type ScopeFailure = Exclude<Awaited<ReturnType<typeof loadGoalScope>>, { status: "ready" }>;

/** Open counts unavailable practice too, not only mistakes currently ready to drill. */
export async function countGoalMistakes(input: {
  goalId: string;
}): Promise<ScopeFailure | { fixed: number; open: number; status: "ready" }> {
  "use cache: private";

  const scope = await loadGoalScope(input.goalId);

  if (scope.status !== "ready") {
    return scope;
  }

  const groups = await prisma.mistake.groupBy({
    _count: { id: true },
    by: ["status"],
    where: {
      ...visibleMistakeWhere,
      userId: scope.userId,
      ...(scope.skillIds ? { skillId: { in: scope.skillIds } } : {}),
    },
  });

  const count = (status: "fixed" | "open") =>
    groups.find((group) => group.status === status)?._count.id ?? 0;

  return { fixed: count("fixed"), open: count("open"), status: "ready" };
}
