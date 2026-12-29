import "server-only";
import { type TransactionClient, db, matching, sql, tables } from "@zoonk/db";

/** One chapter's call, measured on real chapters and rounded up. */
export const CHAPTER_COVERS_MICROS = 40_000;

/** Every try claims one, a step's retries included, so two runs' tries end a failure no retry fixes. */
export const MAX_COVER_ATTEMPTS = 8;

/**
 * A cover is written from its whole chapter, so a lesson everyone reads never gets it from a private
 * chapter that reuses it: its own chapter writes it.
 */
export const OWES_COVER = sql`
  lesson.cover_line IS NULL AND lesson.set_aside_at IS NULL
  AND lesson.visibility = chapter.visibility
  AND lesson.organization_id IS NOT DISTINCT FROM chapter.organization_id
  AND (lesson.visibility = 'public' OR lesson.owner_id IS NOT DISTINCT FROM chapter.owner_id)
`;

/** The chapter each of these lessons gets its cover from, for those without one. */
export async function findChaptersOwingCovers(lessonIds: readonly string[]): Promise<string[]> {
  if (lessonIds.length === 0) {
    return [];
  }

  const { rows } = await db.execute<{ chapterId: string }>(sql`
    SELECT DISTINCT ON (lesson.id) chapter.id AS "chapterId"
    FROM library_lessons lesson
    JOIN chapter_lessons placed ON placed.lesson_id = lesson.id
    JOIN library_chapters chapter ON chapter.id = placed.chapter_id
    WHERE lesson.id = ANY(${sql.param([...lessonIds])}::uuid[])
      AND chapter.cover_attempts < ${MAX_COVER_ATTEMPTS} AND ${OWES_COVER}
    ORDER BY lesson.id, chapter.id = lesson.home_chapter_id DESC NULLS LAST, chapter.id
  `);

  return [...new Set(rows.map((row) => row.chapterId))];
}

/** Its description and its drawing show until the cover is written again. */
export async function dropLessonCover(tx: TransactionClient, lessonId: string): Promise<void> {
  await tx.execute<never>(sql`
    UPDATE library_lessons SET cover_line = NULL, icon_id = NULL, set_title = NULL
    WHERE id = ${lessonId}::uuid
  `);
}

/** Before code writes these over what a published lesson says of itself. */
export async function oweRewordedCover(
  tx: TransactionClient,
  { description, id, title }: { description: string; id: string; title: string },
): Promise<void> {
  const reworded = { OR: [{ description: { ne: description } }, { title: { ne: title } }], id };

  if ((await tx.$count(tables.lessons, matching.lessons(reworded))) > 0) {
    await oweLessonCover(tx, id);
  }
}

/** For a person's change to what the lesson is: its chapters get their tries back too. */
export async function oweLessonCover(tx: TransactionClient, lessonId: string): Promise<void> {
  await dropLessonCover(tx, lessonId);

  await tx.execute<never>(sql`
    UPDATE library_chapters SET cover_attempts = 0
    WHERE cover_attempts > 0
      AND id IN (SELECT chapter_id FROM chapter_lessons WHERE lesson_id = ${lessonId}::uuid)
  `);
}
