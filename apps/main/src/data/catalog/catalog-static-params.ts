import "server-only";
import { listCourses } from "@zoonk/core/courses/list-courses";
import UNLISTED_ROUTE from "./catalog-placeholder.json";

/** Every other course page is written on its first request and kept, so the build stays short as the catalog grows. */
const PRERENDERED_COURSES = 12;

export async function getCourseStaticParams(lang: string) {
  const courses = await listCourses({ language: lang, limit: PRERENDERED_COURSES });

  const params = courses.map((course) => ({
    brandSlug: course.organization.slug,
    courseSlug: course.slug,
  }));

  return params.length > 0
    ? params
    : [{ brandSlug: UNLISTED_ROUTE.brandSlug, courseSlug: UNLISTED_ROUTE.courseSlug }];
}

/** No card is drawn at build: one placeholder makes Next keep each course's card from its first request. */
export function getCourseShareCardStaticParams() {
  return [{ brandSlug: UNLISTED_ROUTE.brandSlug, courseSlug: UNLISTED_ROUTE.courseSlug }];
}
