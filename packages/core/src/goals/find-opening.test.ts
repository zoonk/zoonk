import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { openingCourseFixture } from "./_test-utils/opening-course";
import { type OpeningGoal, findOpening } from "./find-opening";

function openingGoal(attrs: Partial<OpeningGoal>): OpeningGoal {
  return {
    audience: null,
    contentCountry: null,
    details: {},
    hasMaterial: false,
    kind: "learn",
    language: "en",
    primaryCourseId: null,
    productId: null,
    targetLanguage: null,
    title: "Test goal",
    userId: randomUUID(),
    ...attrs,
  };
}

async function findLessonId(attrs: Partial<OpeningGoal>) {
  const found = await findOpening(openingGoal(attrs));
  return found?.lesson.id ?? null;
}

function openSubject(title: string) {
  return findOpening(openingGoal({ details: { breadth: "field" }, title }));
}

describe(findOpening, () => {
  it("opens a language on the general course's first beginner chapter learners talk through", async () => {
    const pair = { format: "language", language: "en", targetLanguage: "eo" } as const;

    const [{ chapters }] = await Promise.all([
      openingCourseFixture({
        ...pair,
        chapters: [
          { mainMode: "reading" },
          { mainMode: "spokenInteraction" },
          { mainMode: "spokenInteraction" },
          { level: "intermediate" },
        ],
        title: "Esperanto",
      }),
      openingCourseFixture({ ...pair, title: "Brazilian Esperanto" }),
    ]);

    const goal = { kind: "language", targetLanguage: "eo" } as const;

    await expect(findOpening(openingGoal(goal))).resolves.toMatchObject({
      lesson: { id: chapters[1]?.lessons[0]?.id },
      ready: true,
      skill: { skill: { id: chapters[1]?.skill.id, level: "beginner" } },
    });

    await expect(findLessonId({ ...goal, details: { level: "intermediate" } })).resolves.toBe(
      chapters[3]?.lessons[0]?.id,
    );

    await expect(findLessonId({ ...goal, details: { level: "advanced" } })).resolves.toBeNull();
  });

  it("opens a learner who holds a simple conversation past the set phrases, whatever one stray level says", async () => {
    const pair = { format: "language", language: "en", targetLanguage: "ia" } as const;
    const talk = { mainMode: "spokenInteraction" } as const;

    const { chapters } = await openingCourseFixture({
      ...pair,
      chapters: [
        { ...talk, cefrLevel: "A2" },
        { ...talk, cefrLevel: "A1" },
        { ...talk, cefrLevel: "A2" },
        { ...talk, cefrLevel: "A1" },
        { ...talk, cefrLevel: "A1" },
        { ...talk, cefrLevel: "A2" },
        { ...talk, cefrLevel: "B1", level: "intermediate" },
      ],
      title: "Interlingua",
    });

    const opened = ["none", "basic", "conversational", "intermediate"].map((level) =>
      findLessonId({ details: { level }, kind: "language", targetLanguage: "ia" }),
    );

    await expect(Promise.all(opened)).resolves.toStrictEqual(
      [0, 0, 5, 6].map((index) => chapters[index]?.lessons[0]?.id),
    );
  });

  it("opens a whole subject on its course's first lesson, and nothing narrower or ambiguous", async () => {
    const subject = `Tide pools ${randomUUID()}`;
    const { chapters } = await openingCourseFixture({ title: subject });

    const goal = {
      details: { breadth: "field", subject: subject.toUpperCase() },
      title: "Learn about tide pools",
    };

    await expect(findLessonId(goal)).resolves.toBe(chapters[0]?.lessons[0]?.id);

    await expect(
      Promise.all([
        findLessonId({ ...goal, hasMaterial: true }),
        findLessonId({ ...goal, kind: "exam" }),
        findLessonId({ ...goal, details: { ...goal.details, breadth: "bounded" } }),
        findLessonId({ ...goal, details: { ...goal.details, purpose: "interview" } }),
        findLessonId({ ...goal, details: { ...goal.details, subject: "Tide pools" } }),
        findLessonId({
          ...goal,
          contentCountry: "BR",
          details: { ...goal.details, countryDependent: true },
        }),
      ]),
    ).resolves.toStrictEqual([null, null, null, null, null, null]);

    await openingCourseFixture({ title: subject });

    await expect(findLessonId(goal)).resolves.toBeNull();
  });

  it("opens a course started from its page on its first chapter, the chosen one or the stated level's", async () => {
    const { chapters, course } = await openingCourseFixture({
      chapters: [{ level: "overview" }, { level: "beginner" }, { level: "advanced" }],
      title: `Started ${randomUUID()}`,
    });

    const open = (chapterId: string | null, level = "none") =>
      findLessonId({
        details: { courseStart: { chapterId }, level },
        primaryCourseId: course.id,
        title: course.title,
      });

    await expect(
      Promise.all([open(null), open(chapters[1]?.chapter.id ?? ""), open(null, "advanced")]),
    ).resolves.toStrictEqual(chapters.map(({ lessons }) => lessons[0]?.id));
  });

  it("names a lesson nobody wrote yet without calling it ready, and passes over a set-aside one", async () => {
    const [unwritten, held] = await Promise.all([
      openingCourseFixture({ chapters: [{ written: false }], title: `Unwritten ${randomUUID()}` }),
      openingCourseFixture({ title: `Held ${randomUUID()}` }),
    ]);

    const [first, second] = held.chapters[0]?.lessons ?? [];

    await db
      .update(tables.lessons)
      .set({ setAsideAt: new Date() })
      .where(eq(tables.lessons.id, foundRow(first).id));

    await expect(openSubject(unwritten.course.title)).resolves.toMatchObject({
      lesson: { id: unwritten.chapters[0]?.lessons[0]?.id },
      ready: false,
    });

    await expect(openSubject(held.course.title)).resolves.toMatchObject({
      lesson: { id: second?.id },
      ready: true,
    });
  });

  it("opens on the next lesson for a learner who already finished the first", async () => {
    const [user, { chapters, course }] = await Promise.all([
      userFixture(),
      openingCourseFixture({ title: `Finished ${randomUUID()}` }),
    ]);

    const [first, second] = chapters[0]?.lessons ?? [];
    await learningEventFixture({ contentIds: { lessonId: first?.id ?? "" }, userId: user.id });

    await expect(
      findLessonId({ details: { breadth: "field" }, title: course.title, userId: user.id }),
    ).resolves.toBe(second?.id);
  });
});
