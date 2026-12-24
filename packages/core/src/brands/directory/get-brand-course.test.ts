import { describe, expect, it } from "vitest";
import { academyCompany, academyCourseFixture } from "../problems/_test-utils/academy-course";
import { getBrandCourse } from "./get-brand-course";

const site = { languages: ["en", "pt"] };

describe(getBrandCourse, () => {
  it("opens a link in another language in the reader's, or as it is when it has no other", async () => {
    const { brandSlug, course, organizationId, productId } = await academyCompany({ site });

    const open = (courseSlug: string, language: string) =>
      getBrandCourse({ brandSlug, courseSlug, language });

    await expect(open(course.slug, "pt")).resolves.toMatchObject({
      course: { id: course.id, slug: course.slug },
      language: "en",
    });

    const translated = await academyCourseFixture({
      language: "pt",
      organizationId,
      originalId: course.id,
      productId,
      title: "Pare de deixar a corrente pular",
    });

    await expect(open(translated.slug, "en")).resolves.toMatchObject({
      course: { id: course.id },
      language: "en",
    });
  });

  it("finds nothing of a page nobody claimed, and no course the company never had", async () => {
    const [hidden, company] = await Promise.all([
      academyCompany({ site: { ...site, claimedAt: null } }),
      academyCompany(),
    ]);

    await expect(
      getBrandCourse({
        brandSlug: hidden.brandSlug,
        courseSlug: hidden.course.slug,
        language: "en",
      }),
    ).resolves.toBeNull();

    await expect(
      getBrandCourse({ brandSlug: company.brandSlug, courseSlug: "nothing", language: "en" }),
    ).resolves.toMatchObject({ course: null });
  });
});
