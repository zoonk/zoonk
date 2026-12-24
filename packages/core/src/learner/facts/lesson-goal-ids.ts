import "server-only";
import { queryRows, sql } from "@zoonk/db";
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

  const rows = await queryRows(
    sql`
   SELECT g.id FROM goals g
   WHERE g.user_id = ${userId}::uuid AND g.status <> 'archived'
     AND (
       EXISTS (${completedLessonRuns({ goalId: sql`g.id`, userId: sql`g.user_id` })})
       OR EXISTS (${savedLessonsForGoal({ goalId: sql`g.id`, userId: sql`g.user_id` })})
     )`,
    { id: "pg/text@1" },
  );

  return rows.map(({ id }) => id);
}
