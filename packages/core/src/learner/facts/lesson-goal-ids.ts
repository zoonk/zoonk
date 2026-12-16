import "server-only";
import { prisma, sql } from "@zoonk/db";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getSavedLessonsCacheTag,
  getUserProgressCacheTag,
} from "../../cache/tags";
import { completedLessonRuns } from "../../completed-lessons/_utils/completed-lesson-runs";
import { savedLessonsForGoal } from "../../saved-lessons/_utils/saved-lessons-for-goal";

export async function readLessonGoalIds(userId: string): Promise<string[]> {
  "use cache: private";

  cacheTag(
    getGoalsCacheTag(userId),
    getSavedLessonsCacheTag(userId),
    getUserProgressCacheTag(userId),
  );

  const rows = await prisma.$queryRaw<{ id: string }[]>`
   SELECT g.id FROM goals g
   WHERE g.user_id = ${userId}::uuid AND g.status <> 'archived'
     AND (
       EXISTS (${completedLessonRuns({ goalId: sql`g.id`, userId: sql`g.user_id` })})
       OR EXISTS (${savedLessonsForGoal({ goalId: sql`g.id`, userId: sql`g.user_id` })})
     )`;

  return rows.map(({ id }) => id);
}
