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
  it("leads through a course's chapters to its end, and from one lesson by itself to the next", async () => {
    const { organizationId, productId } = await company();
    const other = await productFixture({ name: "Floor lamp", organizationId });
    const place = { organizationId, productId };

    const [first, course, second] = await Promise.all([
      pageCourseFixture({ ...place, position: 0, title: "Turn it on" }),
      pageCourseFixture({ ...place, chapters: 2, position: 1, title: "Hang a lamp" }),
      pageCourseFixture({ ...place, position: 2, title: "Read without a headache" }),
      pageCourseFixture({ organizationId, position: 3, productId: other.id, title: "A corner" }),
    ]);

    const [hold, wire] = course.lessons;

    const read = (courseSlug: string, lessonSlug: string | null = null) =>
      getCompanyLesson({ courseSlug, language: "en", lessonSlug, organizationId });

    await expect(read(course.course.slug, hold?.slug)).resolves.toMatchObject({
      course: {
        chapters: [{ title: "Hang a lamp, chapter 1" }, { title: "Hang a lamp, chapter 2" }],
        line: "Hang a lamp, start to end",
      },
      lesson: { id: hold?.id },
      next: {
        courseSlug: course.course.slug,
        lessonSlug: wire?.slug,
        title: "Hang a lamp, part 2",
      },
      nextPicture: { frame: { height: 0.5 } },
    });

    await expect(read(course.course.slug, wire?.slug)).resolves.toMatchObject({
      lesson: { id: wire?.id },
      next: null,
    });

    await expect(read(first.course.slug)).resolves.toMatchObject({
      course: { line: null },
      next: { courseSlug: second.course.slug, lessonSlug: null, title: "Read without a headache" },
    });

    await expect(read(second.course.slug)).resolves.toMatchObject({ next: null });
    await expect(read(course.course.slug)).resolves.toBeNull();
    await expect(read(course.course.slug, "gone")).resolves.toBeNull();
    await expect(read(first.course.slug, first.lessons[0]?.slug)).resolves.toBeNull();
  });

  it("opens an address in any language in the reader's, or as written when there's no other", async () => {
    const { organizationId, productId } = await company({ site: { languages: ["en", "pt"] } });
    const { course, lessons } = await pageCourseFixture({ lessons: 2, organizationId, productId });
    const written = { courseSlug: course.slug, lessonSlug: lessons[1]?.slug ?? "" };

    const read = (address: typeof written, language: string) =>
      getCompanyLesson({ ...address, language, organizationId });

    await expect(read(written, "pt")).resolves.toMatchObject({
      course: { language: "en" },
      isHere: true,
    });

    const translated = await pageCourseFixture({
      language: "pt",
      lessons: 2,
      organizationId,
      originalId: course.id,
      productId,
      title: "Acenda um abajur",
    });

    const inPortuguese = {
      courseSlug: translated.course.slug,
      lessonSlug: translated.lessons[1]?.slug ?? "",
    };

    await expect(read(inPortuguese, "en")).resolves.toMatchObject({
      address: written,
      addresses: { en: written, pt: inPortuguese },
      isHere: false,
      lesson: { id: lessons[1]?.id },
    });

    await expect(read(inPortuguese, "pt")).resolves.toMatchObject({
      isHere: true,
      lesson: { id: translated.lessons[1]?.id },
    });
  });

  it("finds nothing the page hides, and never another company's", async () => {
    const [mine, other] = await Promise.all([company(), company()]);
    const { course } = await pageCourseFixture(mine);

    const read = (organizationId: string) =>
      getCompanyLesson({
        courseSlug: course.slug,
        language: "en",
        lessonSlug: null,
        organizationId,
      });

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
