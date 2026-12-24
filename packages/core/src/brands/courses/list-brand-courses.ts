import "server-only";
import { queryRows, sql } from "@zoonk/db";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";

export type ListedCourse = {
  /** A change someone proposed waits for an admin. */
  hasWaiting: boolean;
  id: string;
  language: string;
  people: number;
  teamOnly: boolean;
  title: string;
};

/**
 * Every course a company has and didn't archive, the most studied first. A plan written for one
 * customer's own case is a course too, and is only theirs.
 */
export async function listBrandCourses({
  organizationId,
  page: askedPage,
}: { organizationId?: string; page?: number } = {}): Promise<
  BrandRefusal | { courses: ListedCourse[]; page: number; pages: number; status: "ready" }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const page = toListPage(askedPage);

  const rows = await queryRows(
    sql`
    SELECT
      course.id,
      course.language,
      course.title,
      course.visibility = 'private' AS "teamOnly",
      count(DISTINCT goal.user_id)::int AS people,
      EXISTS (
        SELECT 1 FROM content_fixes fix
        WHERE fix.organization_id = course.organization_id
          AND fix.status = 'proposed'
          AND (
            fix.unit_id = course.id
            OR fix.unit_id IN (
              SELECT placed.chapter_id FROM course_chapters placed WHERE placed.course_id = course.id
              UNION ALL
              SELECT taught.lesson_id FROM course_chapters placed
              JOIN chapter_lessons taught ON taught.chapter_id = placed.chapter_id
              WHERE placed.course_id = course.id
            )
          )
      ) AS "hasWaiting",
      (count(*) OVER ())::int AS total
    FROM courses course
    LEFT JOIN goals goal
      ON goal.primary_course_id = course.id AND goal.organization_id = course.organization_id
    WHERE course.organization_id = ${reader.organizationId}::uuid AND course.archived_at IS NULL
      AND course.user_id IS NULL
    GROUP BY course.id
    ORDER BY people DESC, course.title, course.id
    LIMIT ${LIST_PAGE_SIZE} OFFSET ${getPageOffset(page)}
  `,
    {
      hasWaiting: "pg/bool@1",
      id: "pg/text@1",
      language: "pg/text@1",
      people: "pg/int4@1",
      teamOnly: "pg/bool@1",
      title: "pg/text@1",
      total: "pg/int4@1",
    },
  );

  return {
    courses: rows.map(({ hasWaiting, id, language, people, teamOnly, title }) => ({
      hasWaiting,
      id,
      language,
      people,
      teamOnly,
      title,
    })),
    page,
    pages: countPages(rows[0]?.total ?? 0),
    status: "ready",
  };
}
