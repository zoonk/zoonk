import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it } from "vitest";
import { getBrandProfile } from "./get-brand-profile";

const language = "en";

describe(getBrandProfile, () => {
  it("shows a company's own words, and none in a language its page isn't in", async () => {
    const { organization, problem } = await brandSiteFixture();
    const brandSlug = organization.slug;

    await expect(getBrandProfile({ brandSlug, language })).resolves.toMatchObject({
      kind: "company",
      problems: [{ id: problem.id, title: problem.title }],
      question: "What's slowing down your invoices?",
    });

    await expect(getBrandProfile({ brandSlug, language: "pt" })).resolves.toMatchObject({
      example: null,
      kind: "company",
      problems: [],
      question: null,
    });
  });

  it("never shows a private page, not even beside a course Zoonk wrote", async () => {
    const [onlyPage, withCourse] = await Promise.all([
      brandSiteFixture({ site: { claimedAt: null } }),
      brandSiteFixture({ site: { claimedAt: null } }),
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
      kind: "zoonk",
      logo: null,
      problems: [],
      question: null,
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
