import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag } from "../cache/tags";
import { readPracticeMistakes } from "../learner/facts/practice-mistakes";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { getScopeSkillIds, scopedMistakes } from "./_utils/mistake-scope";
import { visibleMistakeWhere } from "./_utils/visible-mistake";

async function loadGoalScope(goalId: string) {
  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  cacheTag(getLearnerModelCacheTag(owned.userId));
  const skillIds = await getScopeSkillIds({ goalId, userId: owned.userId });

  return { ...owned, skillIds };
}

type ScopeFailure = Exclude<Awaited<ReturnType<typeof loadGoalScope>>, { status: "ready" }>;

export async function countGoalMistakes(input: {
  goalId: string;
}): Promise<ScopeFailure | { fixed: number; open: number; status: "ready" }> {
  "use cache: private";

  const scope = await loadGoalScope(input.goalId);

  if (scope.status !== "ready") {
    return scope;
  }

  const [fixed, open] = await Promise.all([
    db.$count(
      tables.mistakes,
      matching.mistakes({
        ...visibleMistakeWhere,
        status: "fixed",
        ...scopedMistakes({
          goal: scope.goal,
          learner: scope.goal,
          skillIds: scope.skillIds,
          topicId: undefined,
        }),
      }),
    ),
    readPracticeMistakes(scope.userId, input.goalId),
  ]);

  return { fixed, open: open.length, status: "ready" };
}
