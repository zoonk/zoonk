import "server-only";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getLearningProfileCacheTag,
  getUserSubscriptionCacheTag,
} from "../cache/tags";
import { readLearnerGoals, readLearningProfile } from "../learner/facts/learning-profile";
import { readReadingScripts } from "../learner/facts/reading-scripts";
import { readRecentCountries } from "../learner/facts/recent-countries";
import { readActiveSubscription } from "../learner/facts/subscription";
import { getSession } from "../users/get-session";
import { currentGoal } from "./_utils/current-goal";
import { readGoalPathView } from "./_utils/goal-path-view";
import { loadGoalViews } from "./_utils/goal-view";
import { type GoalView } from "./goal-contract";

type GoalList = { activeGoalId: string | null; goals: GoalView[] };

export async function listCurrentUserGoalPaths(): Promise<GoalList | null> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return null;
  }

  const userId = session.user.id;

  cacheTag(
    getGoalsCacheTag(userId),
    getLearningProfileCacheTag(userId),
    getUserSubscriptionCacheTag(userId),
  );

  const [profile, goals] = await Promise.all([
    readLearningProfile(userId),
    readLearnerGoals(userId),
  ]);

  const activeGoalId = currentGoal({ activeGoalId: profile?.activeGoalId, goals })?.id ?? null;

  const ordered = goals
    .filter((goal) => goal.status !== "archived")
    .toSorted((a, b) => Number(b.id === activeGoalId) - Number(a.id === activeGoalId));

  const views = await loadGoalViews({
    activeGoalId,
    goals: ordered,
    readRecentCountries,
    readScripts: readReadingScripts,
    readSubscription: readActiveSubscription,
  });

  return { activeGoalId, goals: await Promise.all(views.map((goal) => readGoalPathView(goal))) };
}
