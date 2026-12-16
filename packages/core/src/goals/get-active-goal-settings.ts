import "server-only";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../cache/tags";
import { readActiveGoal, readLearningProfile } from "../learner/facts/learning-profile";
import { readLessonGoalIds } from "../learner/facts/lesson-goal-ids";
import { readReadingScripts } from "../learner/facts/reading-scripts";
import { readRecentCountries } from "../learner/facts/recent-countries";
import { countReadyMistakes } from "../mistakes/mistake-availability";
import { getSession } from "../users/get-session";
import { loadGoalCountryViews } from "./_utils/goal-country-views";
import { toGoalSettings } from "./_utils/goal-view";

async function activeGoal() {
  const session = await getSession();
  return session ? readActiveGoal(session.user.id) : null;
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
    return { lessons: false, mistakes: { ready: 0 } };
  }

  const [lessons, ready] = await Promise.all([
    readLessonGoalIds(goal.userId),
    countReadyMistakes({ goalId, userId: goal.userId }),
  ]);

  return { lessons: lessons.includes(goalId), mistakes: { ready } };
}
