import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getSavedLessonsCacheTag } from "../../cache/tags";
import { findCountedGoals } from "../../lesson-player/_utils/lesson-runs";

/** On a company's site, only what was saved from a goal there. */
export async function readSavedLessonIds(userId: string, organizationId?: string) {
  "use cache: private";

  cacheTag(getSavedLessonsCacheTag(userId));

  const goalIds = await findCountedGoals(prisma, { organizationId, userId });

  const rows = await prisma.orm.public.SavedLesson.where({ userId })
    .with((query) => goalIds && query.where((row) => row.goalId.in(goalIds)))
    .select("lessonId")
    .all();

  return new Set(rows.map((row) => row.lessonId));
}
