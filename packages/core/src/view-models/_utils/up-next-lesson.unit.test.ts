import { describe, expect, it } from "vitest";
import { findUpNextLessonId } from "./up-next-lesson";

const UNIT = [
  { done: false, lessonId: "apresentacao" },
  { done: true, lessonId: "perguntas" },
  { done: true, lessonId: "pedidos" },
  { done: false, lessonId: "resumo" },
];

describe(findUpNextLessonId, () => {
  it("takes the lesson the learner started", () => {
    expect(
      findUpNextLessonId({
        activeLessonIds: ["resumo", "apresentacao"],
        lessons: UNIT,
        planLessonIds: ["apresentacao", "resumo"],
      }),
    ).toBe("resumo");
  });

  it("follows the plan's order when no started lesson is on the page", () => {
    expect(
      findUpNextLessonId({
        activeLessonIds: ["other-chapter"],
        lessons: UNIT,
        planLessonIds: ["other-chapter", "resumo", "apresentacao"],
      }),
    ).toBe("resumo");
  });

  it("skips a started lesson the page shows as done", () => {
    expect(
      findUpNextLessonId({
        activeLessonIds: ["pedidos", "apresentacao"],
        lessons: UNIT,
        planLessonIds: [],
      }),
    ).toBe("apresentacao");
  });

  it("takes the first lesson not done when neither a started lesson nor the plan has one here", () => {
    expect(findUpNextLessonId({ activeLessonIds: [], lessons: UNIT, planLessonIds: [] })).toBe(
      "apresentacao",
    );

    expect(
      findUpNextLessonId({
        activeLessonIds: [],
        lessons: UNIT.map((lesson) => ({ ...lesson, done: true })),
        planLessonIds: [],
      }),
    ).toBeNull();
  });
});
