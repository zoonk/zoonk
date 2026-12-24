import "server-only";
import { prisma } from "@zoonk/db";
import { cacheLife } from "next/cache";
import { getSitemapCourseWhere } from "./course-where";
import { isSitemapPage } from "./sitemap-page-ids";
import { warnIfSitemapPageIsFull } from "./sitemap-pages";

type SitemapCourse = { brandSlug: string; courseSlug: string; language: string; updatedAt: Date };

/**
 * Every sitemap read keeps a day: crawlers fetch sitemaps around once a day, and the default 15
 * minutes rebuilt each sitemap page about 150 times a week.
 */
async function listSitemapCoursePage(page: number): Promise<SitemapCourse[]> {
  "use cache";
  cacheLife("days");

  const where = await getSitemapCourseWhere();

  const courses = await prisma.orm.public.Course.where(where)
    .orderBy((course) => course.id.asc())
    .select("language", "slug", "updatedAt")
    .include("organization", (organization) => organization.select("slug"))
    .all();

  warnIfSitemapPageIsFull({ page, resource: "courses", rows: courses.length });

  return courses.map((course) => ({
    brandSlug: course.organization?.slug ?? "",
    courseSlug: course.slug,
    language: course.language,
    updatedAt: course.updatedAt,
  }));
}

export async function listSitemapCourses(page: number): Promise<SitemapCourse[]> {
  return isSitemapPage({ page, resource: "courses" }) ? listSitemapCoursePage(page) : [];
}
