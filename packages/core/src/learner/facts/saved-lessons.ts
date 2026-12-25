import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getSavedLessonsCacheTag } from "../../cache/tags";
import { findCountedGoals } from "../../lesson-player/_utils/lesson-runs";

/** On a company's site, only what was saved from a goal there. */
export async function readSavedLessonIds(userId: string, organizationId?: string) {
  "use cache: private";

  cacheTag(getSavedLessonsCacheTag(userId));

  const goalIds = await findCountedGoals(db, { organizationId, userId });

  const rows = await db.query.savedLessons.findMany({
    columns: { lessonId: true },
    where: { userId, ...(goalIds && { goalId: { in: [...goalIds] } }) },
  });

  return new Set(rows.map((row) => row.lessonId));
}
