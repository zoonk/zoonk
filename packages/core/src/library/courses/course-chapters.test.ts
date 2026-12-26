import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getPublicCourseChapter, listLibraryCourseChapters } from "./course-chapters";

describe(getPublicCourseChapter, () => {
  it("never shows or counts a learner's private chapters and lessons", async () => {
    const owner = await userFixture();

    const [{ chapters, course, lessons }, privateChapter, privateLesson] = await Promise.all([
      catalogCourseFixture({ lessonCounts: [1, 1] }),
      libraryChapterFixture({ ownerId: owner.id, visibility: "private" }),
      libraryLessonFixture({ ownerId: owner.id, visibility: "private" }),
    ]);

    const [chapter, next] = [chapters[0]!, chapters[1]!];

    await Promise.all([
      courseChapterFixture({ chapterId: privateChapter.id, courseId: course.id, position: 2 }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: privateLesson.id, position: 1 }),
    ]);

    mockSession(null);

    await expect(
      getPublicCourseChapter({ chapterSlug: chapter.slug, courseId: course.id }),
    ).resolves.toMatchObject({
      chapter: { id: chapter.id, lessons: [{ id: lessons[0]![0]!.id }] },
      chapters: [
        { id: chapter.id, lessonCount: 1 },
        { id: next.id, lessonCount: 1 },
      ],
      number: 1,
      total: 2,
    });

    await expect(
      getPublicCourseChapter({ chapterSlug: privateChapter.slug, courseId: course.id }),
    ).resolves.toStrictEqual({ chapter: null });

    await expect(listLibraryCourseChapters({ courseId: course.id })).resolves.toStrictEqual([
      { id: chapter.id, lessonCount: 1, title: chapter.title },
      { id: next.id, lessonCount: 1, title: next.title },
    ]);
  });
});
