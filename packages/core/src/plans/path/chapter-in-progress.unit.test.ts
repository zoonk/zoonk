import { describe, expect, it } from "vitest";
import { findChapterInProgress } from "./chapter-in-progress";
import { getLessonKey } from "./plan-units";

type Item = Parameters<typeof findChapterInProgress>[0][number];

function lesson(lessonId: string, chapterId: string, finished?: Date): Item {
  return {
    chapterId,
    completedAt: finished ?? null,
    kind: "lesson",
    lessonId,
    skillId: null,
    status: finished ? "done" : "todo",
  };
}

const earlier = new Date("2026-12-10T12:00:00Z");
const later = new Date("2026-12-12T12:00:00Z");
const setLessonKeys = new Set(["rates-1", "rates-2"].map((id) => getLessonKey(id)));

describe(findChapterInProgress, () => {
  it("never moves for a lesson finished in a set", () => {
    const items = [
      lesson("powers-1", "numbers"),
      lesson("rates-1", "rates", later),
      lesson("rates-2", "rates"),
      lesson("rates-3", "rates"),
    ];

    expect(findChapterInProgress(items, setLessonKeys)).toBeNull();
  });

  it("follows a lesson finished outside the sets", () => {
    const items = [
      lesson("rates-1", "rates", later),
      lesson("rates-2", "rates"),
      lesson("powers-1", "numbers", earlier),
      lesson("powers-2", "numbers"),
    ];

    expect(findChapterInProgress(items, setLessonKeys)).toBe("numbers");
  });
});
