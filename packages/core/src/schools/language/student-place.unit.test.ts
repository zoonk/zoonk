import { describe, expect, it } from "vitest";
import { findLanguagePlace } from "./find-language-place";

const lessons = ["one", "two", "three", "four"].map((id, position) => ({
  chapterId: position < 2 ? "a" : "b",
  chapterTitle: "",
  id,
  isHeld: false,
  level: "beginner" as const,
  minutes: 3,
  picture: null,
  ready: id !== "two",
  title: id,
}));

describe(findLanguagePlace, () => {
  it("keeps a later chapter closed while the next lesson is being written, with the previous one still playable", () => {
    const { next, open, waiting } = findLanguagePlace({
      chapterId: null,
      done: new Set(["one"]),
      lessons,
    });

    expect(next).toBeNull();
    expect(waiting?.id).toBe("two");
    expect(open.map(({ id }) => id)).toStrictEqual(["one"]);
  });

  it("passes over a lesson our checks held back, so nobody waits behind it", () => {
    const { next, waiting } = findLanguagePlace({
      chapterId: null,
      done: new Set(["one"]),
      lessons: lessons.map((lesson) => ({ ...lesson, isHeld: lesson.id === "two" })),
    });

    expect(next?.id).toBe("three");
    expect(waiting?.id).toBe("three");
  });

  it("keeps earlier practice open after a teacher moves a student and opens only one new lesson", () => {
    const { next, open } = findLanguagePlace({ chapterId: "b", done: new Set(["one"]), lessons });

    expect(next?.id).toBe("three");
    expect(open.map(({ id }) => id)).toStrictEqual(["one", "three"]);
  });
});
