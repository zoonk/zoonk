import "server-only";
import { param, preparedRead, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag, getUserProgressCacheTag } from "../../cache/tags";
import { fromIsoDate } from "../../plans/path/plan-date";

const readDayRow = preparedRead({ date: param.day, userId: param.uuid }, (values) =>
  prisma.orm.public.DailyProgress.where({
    date: values.date,
    userId: values.userId,
  }).prepared.first(),
);

/** GET-only fact keyed by learner-local YYYY-MM-DD; writes must read fresh. */
export async function readDayProgress(userId: string, isoDate: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId), getLearnerModelCacheTag(userId));

  return readDayRow({ date: fromIsoDate(isoDate), userId });
}
