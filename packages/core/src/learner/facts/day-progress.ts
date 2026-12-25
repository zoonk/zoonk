import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag, getUserProgressCacheTag } from "../../cache/tags";
import { fromIsoDate } from "../../plans/path/plan-date";

/** GET-only fact keyed by learner-local YYYY-MM-DD; writes must read fresh. */
export async function readDayProgress(userId: string, isoDate: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId), getLearnerModelCacheTag(userId));

  return db.query.dailyProgress
    .findFirst({ where: { date: { eq: fromIsoDate(isoDate) }, userId } })
    .then((row) => row ?? null);
}
