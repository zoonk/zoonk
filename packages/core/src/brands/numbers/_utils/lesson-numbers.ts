import { db, sql } from "@zoonk/db";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";

/** How far visitors got in one lesson of a company's page, its team left out. It names nobody. */
export type LessonNumbers = {
  courseId: string;
  finished: number;
  language: string;
  lessonId: string;
  /** Visits in which someone pressed something, so a page that only loaded isn't one. */
  opened: number;
  /** Each screen it has now, in order, and the visits that got that far. */
  screens: { reached: number; stepId: string }[];
  title: string;
  /** Visits that pressed the button into the product. */
  wentOn: number;
};

/** What a company's numbers cover unless someone asks for another period. */
export const NUMBERS_DAYS = 30;

/**
 * Every lesson a company has for its page, hidden ones included, with what visitors did in it over the
 * last `days` UTC days, today's included: the most opened first. `lessonId` leaves only that one.
 */
export async function countLessonNumbers({
  days,
  lessonId,
  now,
  organizationId,
}: {
  days: number;
  lessonId?: string;
  now: Date;
  organizationId: string;
}): Promise<LessonNumbers[]> {
  const from = new Date(toUTCMidnight(now).getTime() - (days - 1) * MS_PER_DAY).toISOString();

  return (
    await db.execute<LessonNumbers>(sql`
    SELECT
      course.id AS "courseId",
      course.language,
      lesson.id AS "lessonId",
      lesson.title,
      COALESCE(visits.opened, 0) AS opened,
      COALESCE(visits.finished, 0) AS finished,
      COALESCE(visits.went_on, 0) AS "wentOn",
      COALESCE(screens.reached, '[]'::jsonb) AS screens
    FROM academy_courses placed
    JOIN courses course ON course.id = placed.course_id
    JOIN course_chapters part ON part.course_id = course.id
    JOIN chapter_lessons taught ON taught.chapter_id = part.chapter_id
    JOIN library_lessons lesson ON lesson.id = taught.lesson_id
    LEFT JOIN LATERAL (
      SELECT
        sum(counted.opened)::int AS opened,
        sum(counted.finished)::int AS finished,
        sum(counted.went_on)::int AS went_on
      FROM brand_lesson_days counted
      WHERE counted.lesson_id = lesson.id AND counted.day >= ${from}::date
    ) visits ON true
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(
        jsonb_build_object('stepId', step.id, 'reached', (
          -- Every edit writes the lesson's rows again, and a screen's visits stay its own.
          SELECT COALESCE(sum(counted.reached), 0) FROM library_steps version
          JOIN brand_screen_days counted ON counted.step_id = version.id
          WHERE version.lesson_id = lesson.id
            AND COALESCE(version.origin_id, version.id) = COALESCE(step.origin_id, step.id)
            AND counted.day >= ${from}::date
        ))
        ORDER BY step.position
      ) AS reached
      FROM library_steps step
      WHERE step.lesson_id = lesson.id AND step.retired_at IS NULL AND NOT step.staged
    ) screens ON true
    WHERE course.organization_id = ${organizationId}::uuid
      AND course.archived_at IS NULL
      ${lessonId ? sql`AND lesson.id = ${lessonId}::uuid` : sql``}
      AND lesson.content_status = 'completed'
    ORDER BY opened DESC, lesson.title, lesson.id
  `)
  ).rows;
}
