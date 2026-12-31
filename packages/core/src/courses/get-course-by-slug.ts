import "server-only";
import { db, getCourseRouteWhere } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { companyNameTag, getCourseCacheTag, getCourseRouteCacheTag, siteTag } from "../cache/tags";
import { inDefaultScript } from "../language/reading-script/in-default-script";
import { decodeRouteParam } from "../navigation/decode-route-param";
import { SAVED_SUBJECTS } from "./_utils/saved-subjects";

async function getCachedCourse(params: { brandSlug: string; courseSlug: string }) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseRouteCacheTag(params));
  cacheTag(companyNameTag(params.brandSlug));

  const course = await db.query.courses.findFirst({
    where: { ...getCourseRouteWhere(params), visibility: "public" },
    with: {
      categories: SAVED_SUBJECTS,
      organization: { with: { brandSite: { columns: { removedAt: true } } } },
    },
  });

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
  const course = await getCachedCourse({
    brandSlug: decodeRouteParam(params.brandSlug),
    courseSlug: decodeRouteParam(params.courseSlug),
  });

  return course && inDefaultScript(course, course.targetLanguage);
}

export type CourseWithDetails = NonNullable<Awaited<ReturnType<typeof getCourse>>>;
