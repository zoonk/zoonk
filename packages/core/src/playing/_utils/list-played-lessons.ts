import "server-only";
import { type TransactionClient } from "@zoonk/db";

/**
 * Of an instrument's lessons, the ones with something the learner played, by ear or along. A lesson
 * can end without: an app that can't play sets (the store's up to v2.13.0) goes on past them.
 */
export async function listPlayedLessons(
  db: TransactionClient,
  { lessonIds, userId }: { lessonIds: string[]; userId: string },
): Promise<Set<string>> {
  const played = await db.query.lessons.findMany({
    columns: { id: true },
    where: { id: { in: [...lessonIds] }, skills: { skill: { attempts: { userId } } } },
  });

  return new Set(played.map((lesson) => lesson.id));
}
