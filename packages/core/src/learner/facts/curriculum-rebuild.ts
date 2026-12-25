import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";

/** After goal ownership was checked: a live rebuild holds the reveal; its plan records terminal failure. */
export async function readCurriculumRebuild(userId: string, goalId: string): Promise<boolean> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const owed = await db.query.followUps.findFirst({
    columns: { failedAt: true },
    where: { key: goalId, kind: "rebuildGoalCurriculum", userId },
  });

  return owed?.failedAt === null;
}
