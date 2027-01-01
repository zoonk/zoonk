import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { openTeamPage } from "../_utils/team-page";
import { isCourse, listCourseLessons } from "../lessons/company-course";
import { listPlacedCourses } from "../lessons/company-courses";
import { listOutlineLessons } from "./_utils/outline-lessons";

export type LessonToAdd = { id: string; product: string; title: string };

/**
 * The lessons by themselves on the page that a course can take in too: written in its language, not in
 * it already, and its own product's first.
 */
export async function listLessonsToAdd({
  courseId,
  organizationId: company,
}: {
  courseId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { lessons: LessonToAdd[]; status: "ready" }> {
  "use cache: private";

  const opened = await openTeamPage({ company });

  if (opened.status !== "ready") {
    return opened;
  }

  const { organizationId } = opened;

  const course = isUuid(courseId)
    ? await db.query.academyCourses.findFirst({ where: { course: { organizationId }, courseId } })
    : null;

  if (!course) {
    return { status: "notFound" };
  }

  const { language, productId } = course;

  const [{ hidden, listed }, outline] = await Promise.all([
    listPlacedCourses({ language, organizationId }),
    listOutlineLessons({ courseId, organizationId }),
  ]);

  const taken = new Set(outline.map(({ id }) => id));
  const alone = [...listed, ...hidden].filter((row) => !isCourse(row) && row.language === language);

  return {
    lessons: alone
      .toSorted(
        (one, other) =>
          Number(other.product.id === productId) - Number(one.product.id === productId),
      )
      .flatMap((row) =>
        listCourseLessons(row).flatMap(({ id, title }) =>
          taken.has(id) ? [] : [{ id, product: row.product.name, title }],
        ),
      ),
    status: "ready",
  };
}
