import "server-only";
import { db, sql } from "@zoonk/db";
import { getCompanyReader } from "../../companies/get-company-reader";
import { type BrandRefusal } from "../_utils/brand-actor";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";

export type ListedCourse = {
  /** Its lessons are named, so the company can put it on its page. */
  canShow: boolean;
  /** A change someone proposed waits for an admin. */
  hasWaiting: boolean;
  id: string;
  language: string;
  people: number;
  teamOnly: boolean;
  title: string;
};

/**
 * Every course a company has that was never on its page, the most studied first and the team's own
 * last. A plan written for one customer's own case is a course too, and is only theirs.
 */
export async function listBrandCourses({
  organizationId,
  page: askedPage,
}: { organizationId?: string; page?: number } = {}): Promise<
  BrandRefusal | { courses: ListedCourse[]; page: number; pages: number; status: "ready" }
> {
  "use cache: private";

  const reader = await getCompanyReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const page = toListPage(askedPage);

  const rows = (
    await db.execute<ListedCourse & { total: number }>(sql`
    SELECT
      course.id,
      course.language,
      course.title,
      course.visibility = 'private' AS "teamOnly",
      course.visibility = 'public' AND EXISTS (
        SELECT 1 FROM course_chapters placed
        JOIN chapter_lessons taught ON taught.chapter_id = placed.chapter_id
        WHERE placed.course_id = course.id
      ) AS "canShow",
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
      AND NOT EXISTS (SELECT 1 FROM academy_courses listed WHERE listed.course_id = course.id)
    GROUP BY course.id
    ORDER BY "teamOnly", people DESC, course.title, course.id
    LIMIT ${LIST_PAGE_SIZE} OFFSET ${getPageOffset(page)}
  `)
  ).rows;

  return {
    courses: rows.map(({ canShow, hasWaiting, id, language, people, teamOnly, title }) => ({
      canShow,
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
