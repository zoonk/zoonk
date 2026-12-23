import "server-only";
import { cacheTag } from "next/cache";
import { getLearningProfileCacheTag, getMemoryCacheTag } from "../../cache/tags";
import {
  NO_PROFILE_ANSWERS,
  loadProfileQuestionState,
} from "../../profile/questions/_utils/profile-question-state";
import { getLearnerSession } from "../../users/get-session";
import { readLearningProfile } from "./learning-profile";

/** What they told zoonk.com about themselves, health included, is never answered on a company's site. */
export async function readProfileQuestionState(userId: string) {
  "use cache: private";
  cacheTag(getLearningProfileCacheTag(userId), getMemoryCacheTag(userId));

  const session = await getLearnerSession();

  return session?.site
    ? NO_PROFILE_ANSWERS
    : loadProfileQuestionState({ profile: readLearningProfile(userId), userId });
}
