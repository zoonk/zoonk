import "server-only";
import { type Filter, and, prisma } from "@zoonk/db";
import { cacheLife } from "next/cache";
import { getSitemapCourseWhere } from "./course-where";
import { isSitemapPage } from "./sitemap-page-ids";
import { getSitemapPageRowIds, warnIfSitemapPageIsFull } from "./sitemap-pages";

/** A shared chapter is listed once, at its home placement, which is also its canonical URL. */
async function getSitemapLibraryChapterWhere(): Promise<Filter<"Chapter">> {
  const listedCourse = await getSitemapCourseWhere();

  return (chapter) => and(chapter.homeCourse.some(listedCourse), chapter.visibility.eq("public"));
}

type SitemapChapter = {
  brandSlug: string;
  chapterSlug: string;
  courseSlug: string;
  language: string;
  updatedAt: Date;
};

async function listSitemapLibraryChapterPage(page: number): Promise<SitemapChapter[]> {
  "use cache";
  cacheLife("days");

  const [where, ids] = await Promise.all([
    getSitemapLibraryChapterWhere(),
    getSitemapPageRowIds({ page, resource: "library-chapters" }),
  ]);

  const chapters = await prisma.orm.public.Chapter.where(where)
    .where((chapter) => chapter.id.in(ids))
    .orderBy((chapter) => chapter.id.asc())
    .select("slug", "updatedAt")
    .include("homeCourse", (course) =>
      course
        .select("language", "slug")
        .include("organization", (organization) => organization.select("slug")),
    )
    .all();

  warnIfSitemapPageIsFull({ page, resource: "library-chapters", rows: chapters.length });

  return chapters.flatMap(({ homeCourse, slug, updatedAt }) =>
    homeCourse
      ? [
          {
            brandSlug: homeCourse.organization?.slug ?? "",
            chapterSlug: slug,
            courseSlug: homeCourse.slug,
            language: homeCourse.language,
            updatedAt,
          },
        ]
      : [],
  );
}

export async function listSitemapLibraryChapters(page: number): Promise<SitemapChapter[]> {
  return isSitemapPage({ page, resource: "library-chapters" })
    ? listSitemapLibraryChapterPage(page)
    : [];
}
