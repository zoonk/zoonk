import "server-only";
import { db } from "@zoonk/db";
import { cacheLife } from "next/cache";
import { getSitemapCourseWhere } from "./course-where";
import { isSitemapPage } from "./sitemap-page-ids";
import { getSitemapPageRowIds, warnIfSitemapPageIsFull } from "./sitemap-pages";

/** A chapter with a written lesson is listed once, at its home placement, which is also its canonical URL. */
async function getSitemapLibraryChapterWhere() {
  return {
    homeCourse: await getSitemapCourseWhere(),
    lessons: { lesson: { contentStatus: "completed" as const, visibility: "public" as const } },
    visibility: "public" as const,
  };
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

  const chapters = await db.query.chapters.findMany({
    columns: { slug: true, updatedAt: true },
    orderBy: { id: "asc" },
    where: { ...where, id: { in: [...ids] } },
    with: {
      homeCourse: {
        columns: { language: true, slug: true },
        with: { organization: { columns: { slug: true } } },
      },
    },
  });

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
