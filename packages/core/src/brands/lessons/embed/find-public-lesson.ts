import "server-only";
import { db } from "@zoonk/db";
import { getPageLessonTitle } from "../company-course";
import { pageCourseWhere } from "../page-lesson-where";

/** The lesson while anyone can open it: listed on a live page, in a language the page is offered in. */
export async function findPublicLesson({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}): Promise<{ language: string; slug: string; title: string } | null> {
  const course = await db.query.courses.findFirst({
    columns: { language: true, title: true },
    where: {
      ...pageCourseWhere({ id: organizationId }),
      courseChapters: {
        chapter: { lessons: { lesson: { contentStatus: "completed", id: lessonId } } },
      },
    },
    with: {
      courseChapters: {
        columns: {},
        with: {
          chapter: {
            columns: {},
            with: {
              lessons: {
                columns: {},
                where: { lesson: { contentStatus: "completed" } },
                with: { lesson: { columns: { id: true, title: true } } },
              },
            },
          },
        },
      },
      organization: {
        columns: { slug: true },
        with: { brandSite: { columns: { languages: true } } },
      },
    },
  });

  if (!course?.organization?.brandSite?.languages.includes(course.language)) {
    return null;
  }

  const chapters = course.courseChapters.map(({ chapter }) => chapter);

  const lesson = chapters
    .flatMap(({ lessons }) => lessons.map((row) => row.lesson))
    .find(({ id }) => id === lessonId);

  return lesson
    ? {
        language: course.language,
        slug: course.organization.slug,
        title: getPageLessonTitle({ course: { chapters, title: course.title }, lesson }),
      }
    : null;
}
