import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { describe, expect, it } from "vitest";
import { listSitemapCourses } from "./courses";
import { getSitemapPageIds } from "./sitemap-page-ids";

async function listAllSitemapCourses() {
  const pages = getSitemapPageIds("courses");
  const rows = await Promise.all(pages.map((page) => listSitemapCourses(page)));
  return rows.flat();
}

describe(listSitemapCourses, () => {
  it("excludes unpublished courses", async () => {
    const org = await organizationFixture({ kind: "brand" });

    const course = await courseFixture({ isPublished: false, organizationId: org.id });

    const courses = await listAllSitemapCourses();
    const found = courses.find((item) => item.courseSlug === course.slug);

    expect(found).toBeUndefined();
  });

  it("excludes non-brand organization courses", async () => {
    const org = await organizationFixture({ kind: "personal" });

    const course = await courseFixture({ isPublished: true, organizationId: org.id });

    const courses = await listAllSitemapCourses();
    const found = courses.find((item) => item.courseSlug === course.slug);

    expect(found).toBeUndefined();
  });
});
