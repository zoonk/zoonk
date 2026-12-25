import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { normalizeString } from "@zoonk/utils/string";
import { describe, expect, it, vi } from "vitest";
import { listReadyLessons } from "../../catalog/ready-lessons";
import { searchCatalog } from "../../catalog/search-catalog";
import { countCatalogCourses } from "../../courses/count-catalog-courses";
import { getCourse } from "../../courses/get-course-by-slug";
import { listCoursesPage } from "../../courses/list-courses";
import { openingCourseFixture } from "../../goals/_test-utils/opening-course";
import { removeBrandPage } from "./manage";

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready" })),
}));

/** Everywhere someone new could meet a course, by title. */
async function findEverywhere({ language, title }: { language: string; title: string }) {
  const [list, count, search, partial, ready] = await Promise.all([
    listCoursesPage({ language }),
    countCatalogCourses({ language }),
    searchCatalog({ language, query: title }),
    searchCatalog({ language, query: title.slice(0, -1) }),
    listReadyLessons({ language }),
  ]);

  return {
    chapters: search.chapters.map(({ courseTitle }) => courseTitle),
    count: count.total,
    list: list.courses.map((course) => course.title),
    partial: partial.courses.map((course) => course.title),
    ready: ready.status === "ready" ? ready.lessons.map(({ course }) => course.title) : [],
    search: search.courses.map((course) => course.title),
  };
}

describe("a company's courses once its page is taken down", () => {
  it("leave everything new people browse, and stay for whoever already has them", async () => {
    const language = "fy";
    const title = `Harbor invoices ${randomUUID()}`;
    const company = await brandFixture();

    await db
      .insert(tables.brandSites)
      .values({
        claimedAt: new Date(),
        languages: ["en"],
        organizationId: company.id,
        previewKey: randomUUID(),
        state: "ready",
      });

    const [{ chapters, course }, learner] = await Promise.all([
      openingCourseFixture({ language, organizationId: company.id, title }),
      userFixture(),
    ]);

    const [placed] = chapters;

    await Promise.all([
      goalFixture({ language, primaryCourseId: course.id, userId: learner.id }),
      db
        .update(tables.chapters)
        .set({ language, normalizedTitle: normalizeString(title), title })
        .where(eq(tables.chapters.id, placed?.chapter.id ?? "")),
    ]);

    await expect(findEverywhere({ language, title })).resolves.toStrictEqual({
      chapters: [title],
      count: 1,
      list: [title],
      partial: [title],
      ready: [title],
      search: [title],
    });

    await removeBrandPage({ organizationId: company.id });

    await expect(findEverywhere({ language, title })).resolves.toStrictEqual({
      chapters: [],
      count: 0,
      list: [],
      partial: [],
      ready: [],
      search: [],
    });

    await expect(
      getCourse({ brandSlug: company.slug, courseSlug: course.slug }),
    ).resolves.toMatchObject({ id: course.id });
  });
});
