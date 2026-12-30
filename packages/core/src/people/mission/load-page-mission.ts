import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getPersonCacheTag, getUserSessionCacheTag } from "../../cache/tags";
import { getLearnerSession } from "../../users/get-session";
import { hasFinishedLesson } from "./_utils/finished-lesson";
import { readPageSteps } from "./_utils/page-steps";
import { type PageMission } from "./contract";

/**
 * Internal: call it inside a private cache, with the session's `userId`. Offered once they finished
 * a lesson, on Zoonk's own app only, until they did it all or skipped it.
 */
export async function loadPageMission({
  now,
  userId,
}: {
  now: Date;
  userId: string;
}): Promise<PageMission | null> {
  cacheTag(getPersonCacheTag(userId), getUserSessionCacheTag(userId));

  const session = await getLearnerSession();

  if (session?.site) {
    return null;
  }

  const [steps, hasStarted] = await Promise.all([
    readPageSteps({ client: db, now, userId }),
    hasFinishedLesson(userId),
  ]);

  return steps && hasStarted && steps.some(({ isDone }) => !isDone) ? { steps } : null;
}
