import "server-only";
import { getCourseRouteWhere, prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { companyNameTag, getCourseCacheTag, getCourseRouteCacheTag, siteTag } from "../cache/tags";
import { decodeRouteParam } from "../navigation/decode-route-param";

async function getCachedCourse(params: { brandSlug: string; courseSlug: string }) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseRouteCacheTag(params));
  cacheTag(companyNameTag(params.brandSlug));

  const course = await prisma.orm.public.Course.where(getCourseRouteWhere(params))
    .where({ visibility: "public" })
    .include("categories")
    .include("organization", (organization) =>
      organization.include("brandSite", (brandSite) => brandSite.select("removedAt")),
    )
    .first();

  if (course) {
    cacheTag(getCourseCacheTag(course.id));
  }

  // Taking a company's page down takes its courses out of search engines.
  if (course?.organizationId) {
    cacheTag(siteTag(course.organizationId));
  }

  return course;
}

/** Accepts encoded route slugs and normalizes them before caching. */
export async function getCourse(params: { brandSlug: string; courseSlug: string }) {
  return getCachedCourse({
    brandSlug: decodeRouteParam(params.brandSlug),
    courseSlug: decodeRouteParam(params.courseSlug),
  });
}

export type CourseWithDetails = NonNullable<Awaited<ReturnType<typeof getCourse>>>;
