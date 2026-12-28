import { describe, expect, it } from "vitest";
import { findOpenLessons } from "./open-lessons";

const lessons = ["one", "two", "three", "four"].map((id) => ({ id }));

function openTo(input: Partial<Parameters<typeof findOpenLessons>[0]>) {
  const { next, open } = findOpenLessons({
    classLessonIds: [],
    doneLessonIds: [],
    lessons,
    mayGoAhead: false,
    waitsForClass: false,
    ...input,
  });

  return { next: next?.id ?? null, open: open.length };
}

describe(findOpenLessons, () => {
  it("stops one lesson after the class's last", () => {
    expect(openTo({ classLessonIds: ["one", "two"], doneLessonIds: ["one"] })).toStrictEqual({
      next: "two",
      open: 3,
    });
  });

  it("has nothing next for who did all of those, until the class moves on", () => {
    expect(openTo({ classLessonIds: ["one"], doneLessonIds: ["one", "two"] })).toStrictEqual({
      next: null,
      open: 2,
    });
  });

  it("opens every lesson to who may go ahead", () => {
    expect(
      openTo({ classLessonIds: ["one"], doneLessonIds: ["one", "two"], mayGoAhead: true }),
    ).toStrictEqual({ next: "three", open: 4 });
  });

  it("opens nothing new of what a class is taught before its teacher does", () => {
    expect(openTo({ waitsForClass: true })).toStrictEqual({ next: null, open: 0 });

    // What they did in the class they came from stays theirs.
    expect(openTo({ doneLessonIds: ["one"], waitsForClass: true })).toStrictEqual({
      next: null,
      open: 1,
    });
  });

  it("goes one at a time in a class nobody has led, and counts no other course's lesson", () => {
    expect(openTo({ doneLessonIds: ["one"] })).toStrictEqual({ next: "two", open: 2 });
    expect(openTo({ classLessonIds: ["other"] })).toStrictEqual({ next: "one", open: 1 });
    expect(openTo({ classLessonIds: ["four"] })).toStrictEqual({ next: "one", open: 4 });
  });
});
