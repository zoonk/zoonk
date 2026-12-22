import "server-only";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../cache/tags";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { readUserProgress } from "../learner/facts/user-progress";

/** Uses the authenticated learner; null without a session or progress row. */
export async function getUserProgress() {
  "use cache: private";

  const learner = await getLearnerScope();

  if (!learner) {
    return null;
  }

  cacheTag(getUserProgressCacheTag(learner.userId));

  return readUserProgress(learner.userId);
}
