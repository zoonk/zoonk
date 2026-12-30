import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it } from "vitest";
import { listCompanyCourses } from "./company-courses";
import { getCompanyLesson } from "./get-company-lesson";

async function company(site?: Parameters<typeof brandSiteFixture>[0]) {
  const { organization, product } = await brandSiteFixture(site);
  return { organizationId: organization.id, productId: product.id };
}

describe(getCompanyLesson, () => {
  it("leads through a page in its order: why before how, a series in turn, then the next product", async () => {
    const { organizationId, productId } = await company();
    const other = await productFixture({ name: "Floor lamp", organizationId });
    const place = { organizationId, productId };

    const [series, why, last] = await Promise.all([
      pageCourseFixture({ ...place, lessons: 2, title: "Hang a lamp" }),
      pageCourseFixture({ ...place, kind: "why", position: 1, title: "Read without a headache" }),
      pageCourseFixture({
        kind: "why",
        organizationId,
        productId: other.id,
        title: "Light a corner",
      }),
    ]);

    const read = (courseSlug: string, number = 1) =>
      getCompanyLesson({ courseSlug, language: "en", organizationId, place: number });

    await expect(read(why.course.slug)).resolves.toMatchObject({
      next: { courseSlug: series.course.slug, place: 1, title: "Hang a lamp" },
      nextCover: { frame: { height: 0.5 } },
    });

    await expect(read(series.course.slug)).resolves.toMatchObject({
      next: { courseSlug: series.course.slug, place: 2, title: "Hang a lamp, part 2" },
    });

    await expect(read(series.course.slug, 2)).resolves.toMatchObject({
      lesson: { id: series.lessons[1]?.id },
      next: { courseSlug: last.course.slug, place: 1 },
    });

    await expect(read(last.course.slug)).resolves.toMatchObject({ next: null });
    await expect(read(series.course.slug, 3)).resolves.toBeNull();
    await expect(read(series.course.slug, Number.NaN)).resolves.toBeNull();
  });

  it("opens an address in any language in the reader's, or as written when there's no other", async () => {
    const { organizationId, productId } = await company({ site: { languages: ["en", "pt"] } });
    const { course } = await pageCourseFixture({ organizationId, productId });

    const read = (courseSlug: string, language: string) =>
      getCompanyLesson({ courseSlug, language, organizationId, place: 1 });

    await expect(read(course.slug, "pt")).resolves.toMatchObject({ course: { language: "en" } });

    const translated = await pageCourseFixture({
      language: "pt",
      organizationId,
      originalId: course.id,
      productId,
      title: "Acenda um abajur",
    });

    await expect(read(translated.course.slug, "en")).resolves.toMatchObject({
      course: { slug: course.slug },
      slugs: { en: course.slug, pt: translated.course.slug },
    });
  });

  it("finds nothing the page hides, and never another company's", async () => {
    const [mine, other] = await Promise.all([company(), company()]);
    const { course } = await pageCourseFixture(mine);

    const read = (organizationId: string) =>
      getCompanyLesson({ courseSlug: course.slug, language: "en", organizationId, place: 1 });

    await expect(read(other.organizationId)).resolves.toBeNull();
    await expect(read(mine.organizationId)).resolves.not.toBeNull();

    await db
      .update(tables.academyCourses)
      .set({ hiddenAt: new Date() })
      .where(eq(tables.academyCourses.courseId, course.id));

    await expect(read(mine.organizationId)).resolves.toBeNull();

    await expect(
      listCompanyCourses({ language: "en", organizationId: mine.organizationId }),
    ).resolves.toStrictEqual([]);
  });
});
