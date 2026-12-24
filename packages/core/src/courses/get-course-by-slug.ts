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

  const course = await prisma.course.findFirst({
    include: {
      categories: true,
      listedAs: { select: { description: true, isPublished: true } },
      organization: { include: { brandSite: { select: { removedAt: true } } } },
    },
    where: { ...getCourseRouteWhere(params), visibility: "public" },
  });

  if (course) {
    cacheTag(getCourseCacheTag(course.id));
  }

  // This course leaves search engines once people can find the one it's listed as.
  if (course?.listedAsId) {
    cacheTag(getCourseCacheTag(course.listedAsId));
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
