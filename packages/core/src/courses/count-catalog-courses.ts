// @ts-nocheck
import "server-only";
import { db, schema } from "@zoonk/db/drizzle/client";
import { COURSE_CATEGORIES } from "@zoonk/utils/categories";
import { and, count, eq, exists, isNotNull, notExists, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG } from "../cache/tags";

/** Courses can have multiple categories, so their total must not be the sum of category counts. */
export async function countCatalogCourses({ language }: { language: string }) {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const { brandSites, courseCategories, courses, organizations } = schema;
  const one = { one: sql`1` };

  const isListed = and(
    eq(courses.isPublished, true),
    eq(courses.visibility, "public"),
    isNotNull(courses.description),
    eq(courses.language, language),
    exists(db.select(one).from(organizations).where(and(eq(organizations.id, courses.organizationId), eq(organizations.kind, "brand")))),
    notExists(db.select(one).from(brandSites).where(and(eq(brandSites.organizationId, courses.organizationId), isNotNull(brandSites.removedAt)))),
  );

  const [[{ total }], groups] = await Promise.all([
    db.select({ total: count() }).from(courses).where(isListed),
    db.select({ category: courseCategories.category, courseCount: count() }).from(courseCategories).where(exists(db.select(one).from(courses).where(and(eq(courses.id, courseCategories.courseId), isListed)))).groupBy(courseCategories.category),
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
