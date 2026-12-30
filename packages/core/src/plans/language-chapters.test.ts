import { randomUUID } from "node:crypto";
import { db } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";

async function chapterOf(courseId: string, position: number, titles: readonly string[]) {
  const chapter = await libraryChapterFixture({
    homeCourseId: courseId,
    targetLanguage: "it",
    title: titles.at(-1),
  });

  const lessons = await Promise.all(
    titles.map((title) =>
      libraryLessonFixture({ homeChapterId: chapter.id, targetLanguage: "it", title }),
    ),
  );

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId, level: "beginner", position }),
    ...lessons.map((lesson, index) =>
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: index }),
    ),
  ]);

  return { chapterId: chapter.id, sceneId: lessons.at(-1)?.id ?? "" };
}

describe("a language plan's chapters", () => {
  it("has every lesson of a chapter its scene plays, a title another chapter has too", async () => {
    const [user, course] = await Promise.all([
      userFixture(),
      courseFixture({ format: "language", targetLanguage: "it" }),
    ]);

    const table = ["Ask for a table", "Suggest a time", "Book a table by phone"];
    const coffee = ["Invite a friend", "Suggest a time", "Arrange a coffee"];

    const [booking, meeting, bookTable, arrangeToMeet, { goal, plan }] = await Promise.all([
      chapterOf(course.id, 0, table),
      chapterOf(course.id, 1, coffee),
      skillFixture({ level: "beginner", name: `Book a table ${randomUUID()}` }),
      skillFixture({ level: "beginner", name: `Arrange to meet ${randomUUID()}` }),
      unplannedGoalFixture({
        details: { level: "none", targetScore: "A2" },
        kind: "language",
        primaryCourseId: course.id,
        targetLanguage: "it",
        userId: user.id,
      }),
    ]);

    mockSession(user.id);

    // The second topic was matched to what the scene alone is tagged with.
    await Promise.all([
      chapterSkillFixture({ chapterId: booking.chapterId, skillId: bookTable.id }),
      lessonSkillFixture({ lessonId: meeting.sceneId, skillId: arrangeToMeet.id }),
    ]);

    await createGoalPath({
      goalId: goal.id,
      graph: {
        skills: [bookTable, arrangeToMeet].map(({ id, name }) => ({
          area: null,
          lessons: 3,
          name,
          round: 0,
          skillId: id,
          weight: null,
        })),
      },
    });

    const items = await db.query.planItems.findMany({
      columns: { titleSnapshot: true },
      orderBy: { position: "asc" },
      where: { kind: "lesson", planId: plan.id },
    });

    expect(items.map((item) => item.titleSnapshot)).toStrictEqual([...table, ...coffee]);
  });
});
