import { randomUUID } from "node:crypto";
import { type Course, type CourseCategory, prisma } from "@zoonk/db";
import { type FixtureAttrs, fixtureProvenance, jsonAttrs } from "./_utils/fixture-attrs";

export async function courseFixture(attrs?: FixtureAttrs<Course, "landingPage">) {
  return prisma.orm.public.Course.create({
    description: "Test course description",
    language: "en",
    ...fixtureProvenance(),
    normalizedTitle: "test course",
    slug: `test-course-${randomUUID()}`,
    title: "Test Course",
    ...jsonAttrs(attrs),
  });
}

export async function courseCategoryFixture(attrs: Omit<CourseCategory, "id" | "createdAt">) {
  return prisma.orm.public.CourseCategory.create({
    category: attrs.category,
    courseId: attrs.courseId,
  });
}
