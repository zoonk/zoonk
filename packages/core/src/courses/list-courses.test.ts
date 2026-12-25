import { randomUUID } from "node:crypto";
import { db, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { cacheTag } from "next/cache";
import { describe, expect, it } from "vitest";
import { COURSE_LIST_CACHE_TAG } from "../cache/tags";
import { listCatalogChapterLessons } from "../catalog/chapter-lessons";
import { listCatalogCourseChapters } from "../catalog/course-chapters";
import { listCourses, listCoursesPage } from "./list-courses";

function createTestLanguage() {
  return randomUUID().slice(0, 10);
}

describe(listCourses, () => {
  it("lists a shared course only once its page details are written, and never a private one", async () => {
    const language = createTestLanguage();
    const organization = await organizationFixture({ kind: "brand" });

    const [listed] = await Promise.all([
      courseFixture({ isPublished: true, language, organizationId: organization.id }),
      courseFixture({
        description: null,
        isPublished: true,
        language,
        organizationId: organization.id,
      }),
      courseFixture({
        isPublished: true,
        language,
        organizationId: organization.id,
        visibility: "private",
      }),
    ]);

    const [list, page] = await Promise.all([
      listCourses({ language, limit: 100 }),
      listCoursesPage({ language, limit: 100 }),
    ]);

    expect(list.map((course) => course.id)).toStrictEqual([listed.id]);
    expect(page.courses.map((course) => course.id)).toStrictEqual([listed.id]);
    expect(cacheTag).toHaveBeenCalledWith(COURSE_LIST_CACHE_TAG);
  });

  it("marks two listed courses that share a title for different audiences as twins, even across pages", async () => {
    const language = createTestLanguage();
    const organization = await organizationFixture({ kind: "brand" });
    const shared = { isPublished: true, language, organizationId: organization.id };

    const [forProfessionals, forEveryone, alone] = await Promise.all([
      courseFixture({ ...shared, audience: "practitioner", title: "Reproductive medicine" }),
      courseFixture({ ...shared, title: "Reproductive medicine" }),
      courseFixture({ ...shared, title: "Cardiology" }),
    ]);

    const listed = await listCourses({ language });
    const twinOf = (id: string) => listed.find((course) => course.id === id)?.audienceTwin;

    expect(twinOf(forProfessionals.id)).toBe(true);
    expect(twinOf(forEveryone.id)).toBe(true);
    expect(twinOf(alone.id)).toBe(false);

    const firstOnly = await listCoursesPage({ language, limit: 1 });

    expect(firstOnly.courses[0]?.audienceTwin).toBe(firstOnly.courses[0]?.id !== alone.id);
  });

  it("returns only what a course card shows, keeping internal course and organization fields out", async () => {
    const language = createTestLanguage();
    const organization = await organizationFixture({ kind: "brand" });

    const course = await courseFixture({
      audience: "practitioner",
      isPublished: true,
      language,
      organizationId: organization.id,
    });

    const [list, page] = await Promise.all([
      listCourses({ language }),
      listCoursesPage({ language }),
    ]);

    const cardKeys = [
      "audience",
      "audienceTwin",
      "categories",
      "description",
      "id",
      "imageUrl",
      "instrument",
      "language",
      "listsCourses",
      "organization",
      "promise",
      "slug",
      "targetLanguage",
      "title",
    ];

    for (const listed of [list[0], page.courses[0]]) {
      expect(listed).toMatchObject({ audience: "practitioner", id: course.id });
      expect(Object.keys(listed ?? {}).toSorted()).toStrictEqual(cardKeys);

      expect(Object.keys(listed?.organization ?? {}).toSorted()).toStrictEqual([
        "id",
        "logo",
        "name",
        "slug",
      ]);
    }
  });

  it("paginates by newest course first, using IDs to break ties", async () => {
    const language = createTestLanguage();
    const organization = await organizationFixture({ kind: "brand" });

    const ids = Array.from({ length: 5 }, () => randomUUID()).toSorted();

    if (ids.length > 0) {
      await db
        .insert(tables.courses)
        .values(
          ids.map((id, index) => ({
            createdAt: new Date(index === 4 ? "2026-04-01T00:00:00Z" : "2026-04-02T00:00:00Z"),
            description: `Cursor course ${index}`,
            id,
            imageUrl: null,
            isPublished: true,
            language,
            normalizedTitle: `cursor course ${index}`,
            organizationId: organization.id,
            slug: `cursor-${randomUUID()}-${index}`,
            title: `Cursor Course ${index}`,
          })),
        );
    }

    const firstPage = await listCourses({ language, limit: 3 });
    const cursor = firstPage.at(-1);

    expect(cursor).toBeDefined();

    const [secondPage, offsetPage] = await Promise.all([
      listCourses({ cursor: cursor?.id, language, limit: 3 }),
      listCoursesPage({ language, limit: 3, offset: 3 }),
    ]);

    expect(firstPage.map((course) => course.id)).toStrictEqual([ids[3], ids[2], ids[1]]);
    expect(secondPage.map((course) => course.id)).toStrictEqual([ids[0], ids[4]]);
    expect(offsetPage.courses.map((course) => course.id)).toStrictEqual([ids[0], ids[4]]);
    expect(offsetPage.hasMore).toBe(false);
  });

  it("adds each lesson's minutes to its chapter, including language lessons and dedicated activities", async () => {
    const language = createTestLanguage();
    const { chapters, course } = await catalogCourseFixture({ language, lessonCounts: [0] });
    const chapterId = chapters[0]!.id;

    const lessons = await Promise.all([
      libraryLessonFixture({ estimatedMinutes: 4, targetLanguage: "es" }),
      libraryLessonFixture({ estimatedMinutes: 4, targetLanguage: "es" }),
      libraryLessonFixture({ estimatedMinutes: 5 }),
      libraryLessonFixture({
        estimatedMinutes: 5,
        identityKey: "alphabet:ja-Jpan",
        language,
        targetLanguage: "ja",
      }),
    ]);

    await Promise.all(
      lessons.map((lesson, position) =>
        chapterLessonFixture({ chapterId, lessonId: lesson.id, position }),
      ),
    );

    const [outline, chapter] = await Promise.all([
      listCatalogCourseChapters({ courseId: course.id }),
      listCatalogChapterLessons({ chapterId, courseId: course.id }),
    ]);

    const minutes = [3, 3, 5, 5];

    expect(outline?.[0]?.chapter.lessons.map((lesson) => lesson.estimatedMinutes)).toStrictEqual(
      minutes,
    );

    expect(chapter?.lessons.map((lesson) => lesson.estimatedMinutes)).toStrictEqual(minutes);
  });
});
