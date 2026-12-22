import "server-only";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../cache/tags";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { readUserProgress } from "../learner/facts/user-progress";

/**
 * Uses the authenticated learner; null without a session or progress row. Belts and Energy count
 * everything someone learns, so a company's site has neither: they stay on zoonk.com.
 */
export async function getUserProgress() {
  "use cache: private";

  const learner = await getLearnerScope();

  if (!learner || learner.organizationId) {
    return null;
  }

  cacheTag(getUserProgressCacheTag(learner.userId));

  return readUserProgress(learner.userId);
}
