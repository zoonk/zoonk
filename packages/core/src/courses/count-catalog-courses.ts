import "server-only";
import { countRows, getListedCourseWhere, prisma } from "@zoonk/db";
import { COURSE_CATEGORIES } from "@zoonk/utils/categories";
import { cacheLife, cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG } from "../cache/tags";

/** Courses can have multiple categories, so their total must not be the sum of category counts. */
export async function countCatalogCourses({ language }: { language: string }) {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const where = getListedCourseWhere((course) => course.language.eq(language));

  const [total, groups] = await Promise.all([
    countRows(prisma.orm.public.Course.where(where)),
    prisma.orm.public.CourseCategory.where((row) => row.course.some(where))
      .groupBy("category")
      .aggregate((aggregate) => ({ courseCount: aggregate.count() })),
  ]);

  const counts = new Map<string, number>(
    groups.map((group) => [group.category, group.courseCount]),
  );

  return {
    categories: COURSE_CATEGORIES.map((category) => ({
      category,
      courseCount: counts.get(category) ?? 0,
    })),
    total,
  };
}
