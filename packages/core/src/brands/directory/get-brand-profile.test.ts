import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it } from "vitest";
import { PROMISED, academyCompany } from "../problems/_test-utils/academy-course";
import { getBrandProfile } from "./get-brand-profile";

const language = "en";

describe(getBrandProfile, () => {
  it("shows a company's own courses, and none in a language its page isn't in", async () => {
    const { brandSlug, course, organizationId, product } = await academyCompany();
    const { imageUrl, slug, title } = course;

    await db
      .update(tables.brandPages)
      .set({ line: "Invoices for people who work for themselves." })
      .where(eq(tables.brandPages.organizationId, organizationId));

    await expect(getBrandProfile({ brandSlug, language })).resolves.toMatchObject({
      courses: [],
      example: "get paid by my customers on time",
      kind: "company",
      line: "Invoices for people who work for themselves.",
      shelves: [
        {
          courses: [
            {
              id: course.id,
              imageUrl,
              lessons: PROMISED,
              line: "A dirty chain wears out twice as fast.",
              product: { id: product.id, name: product.name, slug: product.slug },
              slug,
              title,
            },
          ],
          guides: [],
        },
      ],
    });

    await expect(getBrandProfile({ brandSlug, language: "pt" })).resolves.toMatchObject({
      example: null,
      firstCourses: [],
      kind: "company",
      line: null,
      shelves: [],
    });

    // A language it turned off leaves its page too, and opens nothing in the apps.
    await db
      .update(tables.brandSites)
      .set({ languages: ["pt"] })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await expect(getBrandProfile({ brandSlug, language })).resolves.toMatchObject({
      example: null,
      line: null,
      shelves: [],
    });
  });

  it("never shows a private page, not even beside a course Zoonk wrote", async () => {
    const [onlyPage, withCourse] = await Promise.all([
      academyCompany({ site: { claimedAt: null } }),
      academyCompany({ site: { claimedAt: null } }),
    ]);

    const course = await courseFixture({
      isPublished: true,
      language,
      organizationId: withCourse.organization.id,
    });

    await expect(
      getBrandProfile({ brandSlug: onlyPage.organization.slug, language }),
    ).resolves.toBeNull();

    await expect(
      getBrandProfile({ brandSlug: withCourse.organization.slug, language }),
    ).resolves.toMatchObject({
      color: null,
      courses: [{ id: course.id }],
      firstCourses: [],
      kind: "zoonk",
      logo: null,
      shelves: [],
      url: null,
    });
  });

  it("finds no page taken down, no brand without a course and not Zoonk's own library", async () => {
    const [{ organization: removed }, empty] = await Promise.all([
      brandSiteFixture({ site: { removedAt: new Date() } }),
      brandFixture(),
    ]);

    await courseFixture({ isPublished: true, language, organizationId: removed.id });

    await expect(
      Promise.all(
        [removed.slug, empty.slug, "ai"].map((brandSlug) =>
          getBrandProfile({ brandSlug, language }),
        ),
      ),
    ).resolves.toStrictEqual([null, null, null]);
  });
});
