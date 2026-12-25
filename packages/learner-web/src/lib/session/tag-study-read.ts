import "server-only";
import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { cacheTag } from "next/cache";

/** Call it inside a `"use cache: private"` read, so the learner's progress and plan writes expire it. */
export async function tagStudyRead() {
  const session = await getLearnerSession();

  if (session) {
    cacheTag(getUserProgressCacheTag(session.user.id), getGoalsCacheTag(session.user.id));
  }
}
