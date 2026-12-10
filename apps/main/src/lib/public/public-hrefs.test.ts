import { describe, expect, it } from "vitest";
import { readLessonOrigin } from "./public-hrefs";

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
      "/today/",
      "/today?next=//evil.com",
      "/today#x",
      "/lessons?shown=100",
      "/lessons?tab=completed",
      "/lessons/x",
      "/pt/today",
      "//today",
      "https://zoonk.com/today",
      "today",
    ]) {
      expect(readLessonOrigin(value)).toBeNull();
    }

    expect(readLessonOrigin(["/today", "/lessons"])).toBeNull();
  });
});
