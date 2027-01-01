import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { openingCourseFixture } from "../goals/_test-utils/opening-course";
import { readyLessonsQuerySchema } from "./ready-lesson-contract";
import { listReadyLessons } from "./ready-lessons";

function openingSkill(course: { id: string; title: string }) {
  const skill = { area: "", description: "", estimatedLessons: 1, level: "beginner" };

  return {
    course: { countrySpecific: false, id: course.id, key: course.id, title: course.title },
    skill: { ...skill, id: course.id, key: course.id, name: course.title },
  };
}

async function titles(input: Parameters<typeof listReadyLessons>[0]) {
  const result = await listReadyLessons(input);
  return result.status === "ready" ? result.lessons.map(({ course }) => course.title) : result;
}

describe(listReadyLessons, () => {
  it("pages written first lessons by title, finds them by the names they show, and skips unwritten ones", async () => {
    const language = "ts";

    const [rome] = await Promise.all([
      openingCourseFixture({ language, title: "Ancient Rome" }),
      ...Array.from({ length: 13 }, (_, index) =>
        openingCourseFixture({ language, title: `Course ${String(index).padStart(2, "0")}` }),
      ),
      openingCourseFixture({ chapters: [{ written: false }], language, title: "Course 99" }),
    ]);

    const first = await listReadyLessons({ language });

    if (first.status !== "ready" || !first.nextCursor) {
      throw new Error("Expected a first page with more after it");
    }

    expect(first.lessons).toHaveLength(12);
    expect(first.lessons[0]).toMatchObject({ course: { title: "Ancient Rome" }, kind: "learn" });

    expect(first.lessons[0]?.lesson).toStrictEqual({
      id: expect.any(String),
      title: expect.any(String),
    });

    await expect(titles({ cursor: first.nextCursor, language })).resolves.toStrictEqual([
      "Course 11",
      "Course 12",
    ]);

    await expect(titles({ language, query: "ancient ROME" })).resolves.toStrictEqual([
      "Ancient Rome",
    ]);

    const [shown, later] = rome.chapters[0]?.lessons ?? [];

    await expect(titles({ language, query: shown?.title.toUpperCase() })).resolves.toStrictEqual([
      "Ancient Rome",
    ]);

    // Written too, but its course's row offers the first lesson.
    await expect(titles({ language, query: later?.title })).resolves.toStrictEqual([]);
  });

  it("reads past pages with nothing to play, so a page is empty only when it's the last", async () => {
    const language = "tn";

    await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        openingCourseFixture({
          chapters: [{ written: false }],
          language,
          title: `Unwritten ${String(index).padStart(2, "0")}`,
        }),
      ),
    );

    await openingCourseFixture({ language, title: "Written" });

    const first = await listReadyLessons({ language });

    expect(first).toMatchObject({ lessons: [{ course: { title: "Written" } }], nextCursor: null });
  });

  it("lists only the lessons of the kind of goal it's asked for", async () => {
    const language = "nso";

    await Promise.all([
      openingCourseFixture({
        format: "language",
        language,
        targetLanguage: "it",
        title: "Italian",
      }),
      openingCourseFixture({ language, title: "Ancient Greece" }),
    ]);

    await expect(titles({ kind: "language", language })).resolves.toStrictEqual(["Italian"]);
    await expect(titles({ kind: "learn", language })).resolves.toStrictEqual(["Ancient Greece"]);
  });

  it("refuses a cursor no page gave", () => {
    const forged = Buffer.from("intro\nabc").toString("base64url");

    expect(readyLessonsQuerySchema.safeParse({ cursor: forged, language: "en" }).success).toBe(
      false,
    );
  });

  it("leaves a waiting goal's own course out, before its plan names it too", async () => {
    const language = "xh";

    const [spanish, physics] = await Promise.all([
      openingCourseFixture({
        format: "language",
        language,
        targetLanguage: "es",
        title: "Spanish",
      }),
      openingCourseFixture({ language, title: "Physics" }),
    ]);

    const learner = await signInLearner();

    const [physicsGoal, spanishGoal] = await Promise.all([
      goalFixture({
        kind: "learn",
        openingSkill: openingSkill(physics.course),
        userId: learner.id,
      }),
      goalFixture({ kind: "language", targetLanguage: "es", userId: learner.id }),
    ]);

    await expect(titles({ goalId: physicsGoal.id, language })).resolves.toStrictEqual([
      spanish.course.title,
    ]);

    await expect(titles({ goalId: spanishGoal.id, language })).resolves.toStrictEqual([
      physics.course.title,
    ]);
  });

  it("reads only the learner's own goal", async () => {
    const [owner, learner] = await Promise.all([userFixture(), userFixture()]);
    const other = await goalFixture({ userId: owner.id });
    mockSession(learner.id);

    await expect(listReadyLessons({ goalId: other.id, language: "xh" })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});
