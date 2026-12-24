import "server-only";
import { type TransactionClient, and } from "@zoonk/db";

/**
 * Of an instrument's lessons, the ones with something the learner played, by ear or along. A lesson
 * can end without: an app that can't play sets (the store's up to v2.13.0) goes on past them.
 */
export async function listPlayedLessons(
  db: TransactionClient,
  { lessonIds, userId }: { lessonIds: string[]; userId: string },
): Promise<Set<string>> {
  const played = await db.orm.public.Lesson.where((row) =>
    and(
      row.id.in(lessonIds),
      row.skills.some((skill) =>
        skill.skill.some((skillRow) =>
          skillRow.attempts.some((attempt) => attempt.userId.eq(userId)),
        ),
      ),
    ),
  )
    .select("id")
    .all();

  return new Set(played.map((lesson) => lesson.id));
}
