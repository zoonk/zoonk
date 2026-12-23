import "server-only";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag, getUserProgressCacheTag } from "../cache/tags";
import { getStudyTimeZone } from "../learner/_utils/goal-time-zone";
import { readActiveGoal } from "../learner/facts/learning-profile";
import { getRequestInstant } from "../learner/facts/request-instant";
import { getLearnerSession } from "../users/get-session";

type RequestProgressDateContext = { currentDate: Date; currentInstant: Date; timeZone: string };

export async function getRequestProgressDateContext(
  deviceZone?: string,
): Promise<RequestProgressDateContext> {
  "use cache: private";

  const [session, currentInstant] = await Promise.all([getLearnerSession(), getRequestInstant()]);

  if (session) {
    const userId = session.user.id;

    cacheTag(
      getGoalsCacheTag(userId),
      getLearnerModelCacheTag(userId),
      getUserProgressCacheTag(userId),
    );
  }

  const goal = session ? await readActiveGoal(session) : null;
  const timeZone = await getStudyTimeZone({ goal, now: currentInstant, timeZone: deviceZone });

  return {
    currentDate: getDateInTimeZone({ date: currentInstant, timeZone }),
    currentInstant,
    timeZone,
  };
}
