import "server-only";
import { db } from "@zoonk/db";
import { listCompanyCourses } from "../company-courses";
import { getPageLessonTitle, listCourseLessons } from "../course-lessons";
import { LIVE_PAGE } from "../page-lesson-where";

/** The lesson while anyone can open it: listed on a live page, in a language the page is offered in. */
export async function findPublicLesson({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}): Promise<{ language: string; slug: string; title: string } | null> {
  const [company, written] = await Promise.all([
    db.query.organizations.findFirst({
      columns: { slug: true },
      where: { id: organizationId, ...LIVE_PAGE },
    }),
    db.query.lessons.findFirst({ columns: { language: true }, where: { id: lessonId } }),
  ]);

  if (!company || !written) {
    return null;
  }

  const { language } = written;
  const courses = await listCompanyCourses({ language, organizationId });

  return (
    courses
      .flatMap((course) =>
        listCourseLessons(course)
          .filter(({ id }) => id === lessonId)
          .map((lesson) => ({
            language,
            slug: company.slug,
            title: getPageLessonTitle({ course, lesson }),
          })),
      )
      .at(0) ?? null
  );
}
