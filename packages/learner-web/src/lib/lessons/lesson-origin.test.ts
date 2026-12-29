import { describe, expect, it } from "vitest";
import { getGoalLessonHref, readLessonOrigin } from "./lesson-origin";

describe(readLessonOrigin, () => {
  it("reads a course's, a chapter's or a lesson's path, with the place on it", () => {
    for (const value of [
      "/b/ai/c/enem-pt",
      "/b/ai/c/enem-pt#try-lesson-1a2b",
      "/b/ai/c/x/ch/y/l/z",
    ]) {
      expect(readLessonOrigin(value)).toStrictEqual({ kind: "catalog", path: value });
    }
  });

  it("never reads anything that could leave the catalog or the app's places", () => {
    for (const value of [
      "//evil.com",
      "https://evil.com/b/a/c/b",
      "/pt/b/ai/c/x",
      "/b/ai/c/x?next=/",
      "/b/ai/c/x/ch",
      "/plan",
      "/learn/",
      "/learn?next=//evil.com",
      "/learn#x",
      "/lessons?shown=100",
      "/lessons?tab=completed",
      "/lessons/x",
      "/pt/learn",
      "//learn",
      "https://zoonk.com/learn",
      "learn",
    ]) {
      expect(readLessonOrigin(value)).toBeNull();
    }

    expect(readLessonOrigin(["/learn", "/lessons"])).toBeNull();
  });
});

describe(getGoalLessonHref, () => {
  const goalId = "01a2526d-891e-7074-824c-4ef8eae2a0cb";

  it("leads a lesson opened for a goal back to where it was opened, naming the goal", () => {
    for (const place of [{ goalId }, { goalId, home: true }]) {
      const query = new URL(getGoalLessonHref({ lessonId: "l", place }), "https://z.test")
        .searchParams;

      expect(
        readLessonOrigin(query.get("from") ?? undefined, query.get("goal") ?? undefined),
      ).toStrictEqual({ goalId, kind: "wait", path: place.home ? "/learn" : `/start/${goalId}` });
    }
  });

  it("reads Learn without a goal, or with something else in its place, as Learn", () => {
    expect(readLessonOrigin("/learn", "not-a-goal")).toStrictEqual({ kind: "app", path: "/learn" });
    expect(readLessonOrigin("/learn")).toStrictEqual({ kind: "app", path: "/learn" });
  });
});
