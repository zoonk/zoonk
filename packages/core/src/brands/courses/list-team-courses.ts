import "server-only";
import { db, sql } from "@zoonk/db";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";

export type TeamCourse = {
  /** A change someone proposed waits for an admin. */
  hasWaiting: boolean;
  id: string;
  language: string;
  title: string;
};

/** Every course only a company's own people take. */
export async function listTeamCourses({
  organizationId,
  page: askedPage,
}: { organizationId?: string; page?: number } = {}): Promise<
  BrandRefusal | { courses: TeamCourse[]; page: number; pages: number; status: "ready" }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const page = toListPage(askedPage);

  const rows = (
    await db.execute<TeamCourse & { total: number }>(sql`
    SELECT
      course.id,
      course.language,
      course.title,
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
    WHERE course.organization_id = ${reader.organizationId}::uuid AND course.archived_at IS NULL
      AND course.user_id IS NULL AND course.visibility = 'private'
    ORDER BY course.title, course.id
    LIMIT ${LIST_PAGE_SIZE} OFFSET ${getPageOffset(page)}
  `)
  ).rows;

  return {
    courses: rows.map(({ total: _total, ...course }) => course),
    page,
    pages: countPages(rows[0]?.total ?? 0),
    status: "ready",
  };
}
