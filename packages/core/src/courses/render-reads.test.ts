import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getLibraryCourse } from "../library/courses/get-library-course";
import { getPublicLibraryLesson } from "../library/lessons/get-public-library-lesson";
import { getChapterHomeRoute, getLessonHomeRoute } from "../library/routes/get-home-route";
import { countCatalogCourses } from "./count-catalog-courses";
import { getCourse } from "./get-course-by-slug";
import { listCoursesPage } from "./list-courses";
import { listPublishedCourseEditions } from "./list-published-course-editions";

describe("public catalog render reads", () => {
  it.each([
    "outline",
    "lesson",
    "count",
    "list",
    "editions",
    "course",
    "chapter home",
    "lesson home",
  ] as const)("reads %s without writing", async (name) => {
    const language = randomUUID().slice(0, 10);
    const family = foundRow(await db.insert(tables.courseFamilies).values({}).returning());

    const { chapters, course, organization, lessons } = await catalogCourseFixture({
      familyId: family.id,
      language,
      lessonCounts: [2, 1],
    });

    mockSession(null);

    const readers = {
      "chapter home": () => getChapterHomeRoute({ chapterId: chapters[0]!.id }),
      count: () => countCatalogCourses({ language }),
      course: () => getCourse({ brandSlug: organization.slug, courseSlug: course.slug }),
      editions: () => listPublishedCourseEditions({ courseId: course.id }),
      lesson: () => getPublicLibraryLesson({ lessonId: lessons[0]![0]!.id }),
      "lesson home": () => getLessonHomeRoute({ lessonId: lessons[0]![0]!.id }),
      list: () => listCoursesPage({ language }),
      outline: () => getLibraryCourse({ courseId: course.id }),
    };

    const counts = await countDatabaseStatements<unknown>(readers[name]);

    expect(counts.writes).toBe(0);

    const expected = {
      "chapter home": { chapterSlug: chapters[0]!.slug, courseSlug: course.slug },
      count: { total: 1 },
      course: { id: course.id },
      editions: [{ id: course.id }],
      lesson: { id: lessons[0]![0]!.id },
      "lesson home": { courseSlug: course.slug, lessonSlug: lessons[0]![0]!.slug },
      list: { courses: [{ id: course.id }] },
      outline: { id: course.id },
    };

    expect(counts.result).toMatchObject(expected[name]);
  });
});
