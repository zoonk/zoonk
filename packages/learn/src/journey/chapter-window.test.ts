import { describe, expect, it } from "vitest";
import { getChapterWindow } from "./chapter-window";

const done = "done" as const;
const current = "current" as const;
const upcoming = "upcoming" as const;

describe(getChapterWindow, () => {
  it("starts one row before the next chapter, so the next one stays in sight", () => {
    const states = [done, done, done, done, done, current, upcoming, upcoming, upcoming];

    expect(getChapterWindow({ states })).toStrictEqual({ end: 8, start: 4 });
  });

  it("follows the chapter the learner is in when done and open chapters interleave", () => {
    const states = [upcoming, done, upcoming, done, done, upcoming, current, upcoming];

    expect(getChapterWindow({ states })).toStrictEqual({ end: 8, start: 4 });
  });
});
