import { randomUUID } from "node:crypto";
import { type Course, type CourseCategory, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs, fixtureProvenance } from "./_utils/fixture-attrs";

export async function courseFixture(attrs?: FixtureAttrs<Course, "landingPage">) {
  return db
    .insert(tables.courses)
    .values({
      description: "Test course description",
      language: "en",
      ...fixtureProvenance(),
      normalizedTitle: "test course",
      slug: `test-course-${randomUUID()}`,
      title: "Test Course",
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

export async function courseCategoryFixture(attrs: Omit<CourseCategory, "id" | "createdAt">) {
  return db
    .insert(tables.courseCategories)
    .values({ category: attrs.category, courseId: attrs.courseId })
    .returning()
    .then(foundRow);
}
