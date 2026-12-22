import "server-only";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../cache/tags";
import { readActiveGoal, readLearningProfile } from "../learner/facts/learning-profile";
import { readLessonGoalIds } from "../learner/facts/lesson-goal-ids";
import { readReadingScripts } from "../learner/facts/reading-scripts";
import { readRecentCountries } from "../learner/facts/recent-countries";
import { getLearnerSession } from "../users/get-session";
import { loadGoalCountryViews } from "./_utils/goal-country-views";
import { toGoalSettings } from "./_utils/goal-view";

async function activeGoal() {
  const session = await getLearnerSession();
  return session ? readActiveGoal(session) : null;
}

export async function getActiveGoalSettings() {
  "use cache: private";

  const goal = await activeGoal();

  if (!goal) {
    return null;
  }

  const { userId } = goal;
  cacheTag(getGoalsCacheTag(userId), getLearningProfileCacheTag(userId));

  const [[view], scripts, lessons] = await Promise.all([
    readLearningProfile(userId).then((profile) =>
      loadGoalCountryViews({ goals: [goal], profile, readRecentCountries }),
    ),
    readReadingScripts(userId),
    readLessonGoalIds(userId),
  ]);

  if (!view) {
    return null;
  }

  return { ...toGoalSettings({ ...view, scripts }), lessons: lessons.includes(goal.id) };
}

export async function getActiveGoalPractice(goalId: string) {
  "use cache: private";

  const goal = await activeGoal();

  if (!goal || goal.id !== goalId) {
    return { lessons: false };
  }

  const lessons = await readLessonGoalIds(goal.userId);
  return { lessons: lessons.includes(goalId) };
}
