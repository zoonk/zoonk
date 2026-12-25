import { randomUUID } from "node:crypto";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { normalizeString } from "@zoonk/utils/string";
import { beforeAll, describe, expect, it } from "vitest";
import { searchCourses } from "./search-courses";

describe(searchCourses, () => {
  let brandOrg: Awaited<ReturnType<typeof organizationFixture>>;

  beforeAll(async () => {
    brandOrg = await organizationFixture({ kind: "brand" });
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
  });
});
