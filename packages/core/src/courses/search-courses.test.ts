import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { normalizeString } from "@zoonk/utils/string";
import { beforeAll, describe, expect, it } from "vitest";
import { searchCourses } from "./search-courses";

describe(searchCourses, () => {
  let brandOrg: Awaited<ReturnType<typeof organizationFixture>>;
  let schoolOrg: Awaited<ReturnType<typeof organizationFixture>>;
  let publishedCourse: Awaited<ReturnType<typeof courseFixture>>;
  let draftCourse: Awaited<ReturnType<typeof courseFixture>>;
  let schoolCourse: Awaited<ReturnType<typeof courseFixture>>;

  beforeAll(async () => {
    [brandOrg, schoolOrg] = await Promise.all([
      organizationFixture({ kind: "brand" }),
      organizationFixture({ kind: "school" }),
    ]);

    [publishedCourse, draftCourse, schoolCourse] = await Promise.all([
      courseFixture({
        isPublished: true,
        language: "en",
        normalizedTitle: normalizeString("Learn JavaScript Basics"),
        organizationId: brandOrg.id,
        title: "Learn JavaScript Basics",
      }),
      courseFixture({
        isPublished: false,
        language: "en",
        normalizedTitle: normalizeString("Draft JavaScript Course"),
        organizationId: brandOrg.id,
        title: "Draft JavaScript Course",
      }),
      courseFixture({
        isPublished: true,
        language: "en",
        normalizedTitle: normalizeString("School JavaScript Course"),
        organizationId: schoolOrg.id,
        title: "School JavaScript Course",
      }),
    ]);
  });

  it("returns empty array for whitespace-only query", async () => {
    const result = await searchCourses({ language: "en", query: "   " });

    expect(result).toStrictEqual([]);
  });

  it("search handles accented characters", async () => {
    const accentedCourse = await courseFixture({
      isPublished: true,
      language: "pt",
      normalizedTitle: normalizeString("Programação em Python"),
      organizationId: brandOrg.id,
      title: "Programação em Python",
    });

    const withAccent = await searchCourses({ language: "pt", query: "Programação" });

    const withoutAccent = await searchCourses({ language: "pt", query: "Programacao" });

    const withAccentIds = withAccent.map((course) => course.id);
    const withoutAccentIds = withoutAccent.map((course) => course.id);

    expect(withAccentIds).toContain(accentedCourse.id);
    expect(withoutAccentIds).toContain(accentedCourse.id);
  });

  it("returns all languages but sorts user's language first", async () => {
    const uniqueId = randomUUID().slice(0, 8);
    const searchTerm = `langorder${uniqueId}`;

    const [enCourse, ptCourse] = await Promise.all([
      courseFixture({
        isPublished: true,
        language: "en",
        normalizedTitle: searchTerm,
        organizationId: brandOrg.id,
        title: searchTerm,
      }),
      courseFixture({
        isPublished: true,
        language: "pt",
        normalizedTitle: searchTerm,
        organizationId: brandOrg.id,
        title: searchTerm,
      }),
    ]);

    const enResult = await searchCourses({ language: "en", query: searchTerm });

    const ptResult = await searchCourses({ language: "pt", query: searchTerm });

    const enIds = enResult.map((course) => course.id);
    const ptIds = ptResult.map((course) => course.id);

    expect(enIds).toContain(enCourse.id);
    expect(enIds).toContain(ptCourse.id);
    expect(ptIds).toContain(enCourse.id);
    expect(ptIds).toContain(ptCourse.id);

    expect(enResult[0]?.language).toBe("en");
    expect(ptResult[0]?.language).toBe("pt");
  });

  it("returns only published courses from brand orgs", async () => {
    const result = await searchCourses({ language: "en", query: "JavaScript" });

    const ids = result.map((course) => course.id);

    expect(ids).toContain(publishedCourse.id);
    expect(ids).not.toContain(draftCourse.id);
    expect(ids).not.toContain(schoolCourse.id);
  });

  it("leaves out a course whose page details aren't written yet and a private course", async () => {
    const title = `Listed search ${randomUUID()}`;
    const shared = { isPublished: true, language: "en", normalizedTitle: normalizeString(title) };

    const [listed] = await Promise.all([
      courseFixture({ ...shared, organizationId: brandOrg.id, title }),
      courseFixture({ ...shared, description: null, organizationId: brandOrg.id, title }),
      courseFixture({ ...shared, organizationId: brandOrg.id, title, visibility: "private" }),
    ]);

    const result = await searchCourses({ language: "en", limit: 10, query: title });

    expect(result.map((course) => course.id)).toStrictEqual([listed.id]);
  });

  it("returns exact match first", async () => {
    const uniqueId = randomUUID().slice(0, 8);
    const searchTerm = `exactmatch${uniqueId}`;

    const [exactMatch, containsMatch1, containsMatch2] = await Promise.all([
      courseFixture({
        isPublished: true,
        language: "en",
        normalizedTitle: searchTerm,
        organizationId: brandOrg.id,
        title: searchTerm,
      }),
      courseFixture({
        isPublished: true,
        language: "en",
        normalizedTitle: `advanced ${searchTerm}`,
        organizationId: brandOrg.id,
        title: `Advanced ${searchTerm}`,
      }),
      courseFixture({
        isPublished: true,
        language: "en",
        normalizedTitle: `${searchTerm} fundamentals`,
        organizationId: brandOrg.id,
        title: `${searchTerm} Fundamentals`,
      }),
    ]);

    const result = await searchCourses({ language: "en", query: searchTerm });

    const ids = result.map((course) => course.id);

    expect(ids).toContain(exactMatch.id);
    expect(ids).toContain(containsMatch1.id);
    expect(ids).toContain(containsMatch2.id);
    expect(result[0]?.id).toBe(exactMatch.id);
  });

  it("respects offset parameter for pagination", async () => {
    const uniqueId = randomUUID().slice(0, 8);
    const searchTerm = `paginationtest${uniqueId}`;

    await prisma.course.createMany({
      data: Array.from({ length: 5 }, (_, i) => ({
        description: `Pagination test course ${i}`,
        imageUrl: "https://example.com/image.jpg",
        isPublished: true,
        language: "en",
        normalizedTitle: `${searchTerm} course ${i}`,
        organizationId: brandOrg.id,
        slug: `pagination-test-${uniqueId}-${i}`,
        title: `${searchTerm} Course ${i}`,
      })),
    });

    const firstPage = await searchCourses({ language: "en", limit: 2, query: searchTerm });

    const secondPage = await searchCourses({
      language: "en",
      limit: 2,
      offset: 2,
      query: searchTerm,
    });

    const thirdPage = await searchCourses({
      language: "en",
      limit: 2,
      offset: 4,
      query: searchTerm,
    });

    expect(firstPage).toHaveLength(2);
    expect(secondPage).toHaveLength(2);
    expect(thirdPage).toHaveLength(1);

    const firstPageIds = firstPage.map((course) => course.id);
    const secondPageIds = secondPage.map((course) => course.id);
    const thirdPageIds = thirdPage.map((course) => course.id);

    const allIds = [...firstPageIds, ...secondPageIds, ...thirdPageIds];
    const uniqueIds = new Set(allIds);

    expect(uniqueIds.size).toBe(5);
  });

  it("paginates beyond the first 100 results without repeating an earlier page", async () => {
    const uniqueId = randomUUID().slice(0, 8);
    const searchTerm = `largeoffset${uniqueId}`;

    await prisma.course.createMany({
      data: Array.from({ length: 140 }, (_, index) => ({
        description: `Large offset course ${index}`,
        isPublished: true,
        language: "en",
        normalizedTitle: `${searchTerm} course ${index}`,
        organizationId: brandOrg.id,
        slug: `large-offset-${uniqueId}-${index}`,
        title: `${searchTerm} Course ${index}`,
      })),
    });

    const pageAt100 = await searchCourses({
      language: "en",
      limit: 20,
      offset: 100,
      query: searchTerm,
    });

    const pageAt120 = await searchCourses({
      language: "en",
      limit: 20,
      offset: 120,
      query: searchTerm,
    });

    expect(pageAt100).toHaveLength(20);
    expect(pageAt120).toHaveLength(20);
    expect(pageAt100.map((course) => course.id)).not.toContain(pageAt120[0]?.id);
    expect(new Set([...pageAt100, ...pageAt120].map((course) => course.id)).size).toBe(40);
  });

  it("finds a course by the title of one the catalog lists as it, and never lists that one", async () => {
    const word = `alias${randomUUID().slice(0, 8)}`;

    const course = await courseFixture({
      isPublished: true,
      normalizedTitle: `${word} accounting`,
      organizationId: brandOrg.id,
      title: `${word} accounting`,
    });

    await courseFixture({
      isPublished: true,
      listedAsId: course.id,
      normalizedTitle: `general bookkeeping ${word}`,
      organizationId: brandOrg.id,
      title: `General bookkeeping ${word}`,
    });

    const found = await Promise.all([
      searchCourses({ language: "en", query: `General bookkeeping ${word}` }),
      searchCourses({ language: "en", query: `bookkeeping ${word}` }),
      searchCourses({ language: "en", query: word }),
      searchCourses({ language: "en", query: `eeping ${word}` }),
    ]);

    expect(found.map((courses) => courses.map(({ id }) => id))).toStrictEqual([
      [course.id],
      [course.id],
      [course.id],
      [],
    ]);

    await expect(searchCourses({ language: "en", offset: 1, query: word })).resolves.toStrictEqual(
      [],
    );
  });

  it("keeps finding a course listed as one nobody can find yet", async () => {
    const title = `alias${randomUUID().slice(0, 8)}`;
    const waiting = await courseFixture({ isPublished: false, organizationId: brandOrg.id });

    const course = await courseFixture({
      isPublished: true,
      listedAsId: waiting.id,
      normalizedTitle: title,
      organizationId: brandOrg.id,
      title,
    });

    const found = await searchCourses({ language: "en", query: title });

    expect(found.map(({ id }) => id)).toStrictEqual([course.id]);
  });
});
