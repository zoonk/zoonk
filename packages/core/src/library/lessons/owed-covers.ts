import "server-only";
import { type TransactionClient, db, sql } from "@zoonk/db";
import { LAW_IDENTITY_PREFIX } from "../../requirements/law-identity";
import { INSTRUMENT_IDENTITY_PREFIX } from "../instruments/contract";

/** Every try claims one, a step's retries included, so two runs' tries end a failure no retry fixes. */
export const MAX_COVER_ATTEMPTS = 8;

/**
 * A cover is written from its whole chapter, so a lesson everyone reads never gets it from a private
 * chapter that reuses it: its own chapter writes it. Code gives an instrument's lessons and a law's theirs.
 */
export const OWES_COVER = sql`
  lesson.cover_line IS NULL AND lesson.set_aside_at IS NULL
  AND NOT starts_with(lesson.identity_key, ${INSTRUMENT_IDENTITY_PREFIX})
  AND NOT starts_with(lesson.identity_key, ${LAW_IDENTITY_PREFIX})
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

/** What's owed of one course, which a company's gets as soon as its lessons are named. */
export async function findCourseChaptersOwingCovers(courseId: string): Promise<string[]> {
  const placed = await db.query.chapterLessons.findMany({
    columns: { lessonId: true },
    orderBy: { lessonId: "asc" },
    where: { chapter: { courses: { courseId } } },
  });

  return findChaptersOwingCovers(placed.map(({ lessonId }) => lessonId));
}

/** Its description and its drawing show until the cover is written again. A law's lesson keeps its picture, which no cover gives it. */
export async function dropLessonCover(tx: TransactionClient, lessonId: string): Promise<void> {
  await tx.execute<never>(sql`
    UPDATE library_lessons SET cover_line = NULL, set_title = NULL,
      icon_id = CASE WHEN starts_with(identity_key, ${LAW_IDENTITY_PREFIX}) THEN icon_id END
    WHERE id = ${lessonId}::uuid
  `);
}

/**
 * For Zoonk's own change to what the lesson is: its chapters get their tries back too. Never for a
 * company's, which is free to make, and Zoonk pays for a cover while the company has no plan.
 */
export async function oweLessonCover(tx: TransactionClient, lessonId: string): Promise<void> {
  await dropLessonCover(tx, lessonId);

  await tx.execute<never>(sql`
    UPDATE library_chapters SET cover_attempts = 0
    WHERE cover_attempts > 0
      AND id IN (SELECT chapter_id FROM chapter_lessons WHERE lesson_id = ${lessonId}::uuid)
  `);
}
