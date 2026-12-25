import { db, eq, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { findEarlyOutlineChapter } from "./early-outline-chapter";

describe(findEarlyOutlineChapter, () => {
  it("keeps a finished early chapter with its position and the goals that already plan its lessons", async () => {
    const [course, chapter, lesson, user] = await Promise.all([
      courseFixture(),
      libraryChapterFixture({ level: "beginner", outlineStatus: "completed" }),
      libraryLessonFixture(),
      userFixture(),
    ]);

    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });

    await Promise.all([
      courseChapterFixture({
        chapterId: chapter.id,
        courseId: course.id,
        level: "beginner",
        position: 0,
      }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
      planItemFixture({ lessonId: lesson.id, planId: plan.id, position: 0 }),
    ]);

    await expect(
      findEarlyOutlineChapter({ courseId: course.id, level: "beginner", nextPosition: 0 }),
    ).resolves.toStrictEqual({ chapterId: chapter.id, goalIds: [goal.id], position: 0 });

    await expect(
      findEarlyOutlineChapter({ courseId: course.id, level: "beginner", nextPosition: 1 }),
    ).resolves.toBeNull();
  });

  it("takes an unfinished early chapter out of the band, so the retry writes it again", async () => {
    const [course, chapter] = await Promise.all([
      courseFixture(),
      libraryChapterFixture({ level: "beginner", outlineStatus: "failed" }),
    ]);

    await courseChapterFixture({
      chapterId: chapter.id,
      courseId: course.id,
      level: "beginner",
      position: 0,
    });

    await expect(
      findEarlyOutlineChapter({ courseId: course.id, level: "beginner", nextPosition: 0 }),
    ).resolves.toBeNull();

    await expect(
      db.$count(tables.courseChapters, eq(tables.courseChapters.courseId, course.id)),
    ).resolves.toBe(0);
  });
});
