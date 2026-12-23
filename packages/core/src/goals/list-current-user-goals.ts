import "server-only";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getLearningProfileCacheTag,
  getUserSubscriptionCacheTag,
} from "../cache/tags";
import { readLearnerGoals, readSelection } from "../learner/facts/learning-profile";
import { readReadingScripts } from "../learner/facts/reading-scripts";
import { readRecentCountries } from "../learner/facts/recent-countries";
import { getLearnerSession } from "../users/get-session";
import { currentGoal } from "./_utils/current-goal";
import { readGoalPathView } from "./_utils/goal-path-view";
import { loadGoalViews } from "./_utils/goal-view";
import { type GoalView } from "./goal-contract";

type GoalList = { activeGoalId: string | null; goals: GoalView[] };

export async function listCurrentUserGoalPaths(): Promise<GoalList | null> {
  "use cache: private";

  const session = await getLearnerSession();

  if (!session) {
    return null;
  }

  const userId = session.user.id;

  cacheTag(
    getGoalsCacheTag(userId),
    getLearningProfileCacheTag(userId),
    getUserSubscriptionCacheTag(userId),
  );

  const [selection, goals] = await Promise.all([readSelection(session), readLearnerGoals(session)]);

  const activeGoalId = currentGoal({ activeGoalId: selection, goals })?.id ?? null;

  const ordered = goals
    .filter((goal) => goal.status !== "archived")
    .toSorted((a, b) => Number(b.id === activeGoalId) - Number(a.id === activeGoalId));

  const views = await loadGoalViews({
    activeGoalId,
    goals: ordered,
    readRecentCountries,
    readScripts: readReadingScripts,
  });

  return { activeGoalId, goals: await Promise.all(views.map((goal) => readGoalPathView(goal))) };
}
