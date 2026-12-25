import "server-only";
import { count, db, getListedCourseWhere, matching, tables } from "@zoonk/db";
import { COURSE_CATEGORIES } from "@zoonk/utils/categories";
import { cacheLife, cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG } from "../cache/tags";

/** Courses can have multiple categories, so their total must not be the sum of category counts. */
export async function countCatalogCourses({ language }: { language: string }) {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const where = getListedCourseWhere({ language });

  const [total, groups] = await Promise.all([
    db.$count(tables.courses, matching.courses(where)),
    db
      .select({ category: tables.courseCategories.category, courses: count() })
      .from(tables.courseCategories)
      .where(matching.courseCategories({ course: where }))
      .groupBy(tables.courseCategories.category),
  ]);

  const counts = new Map(groups.map((group) => [group.category, group.courses]));

  return {
    categories: COURSE_CATEGORIES.map((category) => ({
      category,
      courseCount: counts.get(category) ?? 0,
    })),
    total,
  };
}
