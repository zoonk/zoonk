import { type GoalKind, found, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { assert, describe, expect, it } from "vitest";
import { openingCourseFixture } from "../goals/_test-utils/opening-course";
import { listPopularOpenings } from "./sample-lessons";

type OpeningCourse = Awaited<ReturnType<typeof openingCourseFixture>>;

function firstLessonId({ chapters }: OpeningCourse) {
  return chapters[0]?.lessons[0]?.id;
}

describe(listPopularOpenings, () => {
  it("offers one written first lesson per kind, from the courses most goals followed lately", async () => {
    const language = "zu";
    const user = await userFixture();

    const follow = ({
      course,
      createdAt,
      goals,
      kind,
    }: {
      course: OpeningCourse;
      createdAt?: Date;
      goals: number;
      kind: GoalKind;
    }) =>
      Promise.all(
        Array.from({ length: goals }, () =>
          goalFixture({ createdAt, kind, primaryCourseId: course.course.id, userId: user.id }),
        ),
      );

    const course = (title: string, attrs = {}) =>
      openingCourseFixture({ language, title, ...attrs });

    const [spanish, unwritten, math, oldFavorite, physics, biology, hidden] = await Promise.all([
      course("Spanish", { format: "language", targetLanguage: "es" }),
      course("Korean", {
        chapters: [{ written: false }],
        format: "language",
        targetLanguage: "ko",
      }),
      course("Mathematics", { chapters: [{ level: "intermediate" }] }),
      course("Astronomy"),
      course("Physics"),
      course("Biology"),
      course("My notes", { isPublished: false }),
    ]);

    await Promise.all([
      follow({ course: unwritten, goals: 3, kind: "language" }),
      follow({ course: spanish, goals: 1, kind: "language" }),
      follow({ course: math, goals: 2, kind: "exam" }),
      follow({
        course: oldFavorite,
        createdAt: new Date(Date.now() - 91 * MS_PER_DAY),
        goals: 4,
        kind: "learn",
      }),
      follow({ course: hidden, goals: 4, kind: "learn" }),
      follow({ course: physics, goals: 2, kind: "learn" }),
      follow({ course: biology, goals: 1, kind: "learn" }),
    ]);

    await expect(listPopularOpenings(language)).resolves.toMatchObject([
      {
        course: { id: spanish.course.id, targetLanguage: "es" },
        kind: "language",
        lesson: { id: firstLessonId(spanish) },
      },
      { course: { title: "Mathematics" }, kind: "exam", lesson: { id: firstLessonId(math) } },
      { course: { title: "Physics" }, kind: "learn", lesson: { id: firstLessonId(physics) } },
    ]);

    const [firstLesson, secondLesson] = spanish.chapters[0]?.lessons ?? [];
    assert(firstLesson && secondLesson);

    await found(
      prisma.orm.public.Lesson.where({ id: firstLesson.id }).updateAll({ setAsideAt: new Date() }),
    );

    await found(
      prisma.orm.public.Lesson.where({ id: secondLesson.id }).updateAll({
        contentStatus: "pending",
      }),
    );

    const refilled = await listPopularOpenings(language);

    expect(refilled.map(({ course: { title } }) => title)).toStrictEqual([
      "Mathematics",
      "Physics",
      "Biology",
    ]);
  });

  it("shows a language at most once, so the exam and course rows skip a course that teaches one", async () => {
    const language = "st";
    const user = await userFixture();

    const course = (title: string, targetLanguage: string | null) =>
      openingCourseFixture({
        format: targetLanguage ? "language" : "core",
        language,
        targetLanguage,
        title,
      });

    const [italian, english, spanish, portuguese] = await Promise.all([
      course("Italian", "it"),
      course("English", "en"),
      course("Spanish", "es"),
      course("Portuguese", null),
    ]);

    const follow = (followed: OpeningCourse, kind: GoalKind, goals = 1) =>
      Promise.all(
        Array.from({ length: goals }, () =>
          goalFixture({ kind, primaryCourseId: followed.course.id, userId: user.id }),
        ),
      );

    await Promise.all([
      follow(italian, "language", 2),
      follow(english, "language"),
      follow(spanish, "exam", 2),
    ]);

    const languagesOnly = await listPopularOpenings(language);

    expect(languagesOnly.map(({ course: { title } }) => title)).toStrictEqual(["Italian"]);

    await follow(portuguese, "exam");

    const varied = await listPopularOpenings(language);

    expect(varied.map(({ course: { title }, kind }) => [kind, title])).toStrictEqual([
      ["language", "Italian"],
      ["exam", "Portuguese"],
    ]);
  });
});
