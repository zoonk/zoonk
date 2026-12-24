import "server-only";
import { QUICK_LESSON_KEY_WHERE as isQuickLesson } from "@zoonk/core/library/quick-lessons/quick-lesson-identity";
import { type Filter, and, not, prisma } from "@zoonk/db";
import { cacheLife } from "next/cache";
import { getSitemapCourseWhere } from "./course-where";
import { isSitemapPage } from "./sitemap-page-ids";
import { getSitemapPageRowIds, warnIfSitemapPageIsFull } from "./sitemap-pages";

/**
 * A shared lesson is listed once, at its home placement, which is also its canonical URL. A skill's
 * quick lesson isn't listed: no chapter lists it.
 */
async function getSitemapLibraryLessonWhere(): Promise<Filter<"Lesson">> {
  const listedCourse = await getSitemapCourseWhere();

  return (lesson, tools) =>
    and(
      not(isQuickLesson(lesson, tools)),
      lesson.homeChapter.some((chapter) =>
        and(chapter.homeCourse.some(listedCourse), chapter.visibility.eq("public")),
      ),
      lesson.visibility.eq("public"),
    );
}

type SitemapLesson = {
  brandSlug: string;
  chapterSlug: string;
  courseSlug: string;
  language: string;
  lessonSlug: string;
  updatedAt: Date;
};

async function listSitemapLibraryLessonPage(page: number): Promise<SitemapLesson[]> {
  "use cache";
  cacheLife("days");

  const [where, ids] = await Promise.all([
    getSitemapLibraryLessonWhere(),
    getSitemapPageRowIds({ page, resource: "library-lessons" }),
  ]);

  const lessons = await prisma.orm.public.Lesson.where(where)
    .where((lesson) => lesson.id.in(ids))
    .orderBy((lesson) => lesson.id.asc())
    .select("slug", "updatedAt")
    .include("homeChapter", (chapter) =>
      chapter
        .select("slug")
        .include("homeCourse", (course) =>
          course
            .select("language", "slug")
            .include("organization", (organization) => organization.select("slug")),
        ),
    )
    .all();

  warnIfSitemapPageIsFull({ page, resource: "library-lessons", rows: lessons.length });

  return lessons.flatMap(({ homeChapter, slug, updatedAt }) =>
    homeChapter?.homeCourse
      ? [
          {
            brandSlug: homeChapter.homeCourse.organization?.slug ?? "",
            chapterSlug: homeChapter.slug,
            courseSlug: homeChapter.homeCourse.slug,
            language: homeChapter.homeCourse.language,
            lessonSlug: slug,
            updatedAt,
          },
        ]
      : [],
  );
}

export async function listSitemapLibraryLessons(page: number): Promise<SitemapLesson[]> {
  return isSitemapPage({ page, resource: "library-lessons" })
    ? listSitemapLibraryLessonPage(page)
    : [];
}
