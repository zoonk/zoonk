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

const openedAt = new Date("2026-12-11T12:00:00Z");
const before = new Date("2026-12-10T12:00:00Z");
const after = new Date("2026-12-12T12:00:00Z");

const openSet = { keys: new Set(["rates-1", "rates-2"].map((id) => getLessonKey(id))), openedAt };

describe(findChapterInProgress, () => {
  it("is the open set's chapter whether or not one of its lessons is finished yet", () => {
    const items = [
      lesson("powers-1", "numbers", before),
      lesson("powers-2", "numbers"),
      lesson("rates-1", "rates"),
      lesson("rates-2", "rates"),
      lesson("rates-3", "rates"),
    ];

    const studied = items.map((item) =>
      item.lessonId === "rates-1" ? lesson("rates-1", "rates", after) : item,
    );

    expect(findChapterInProgress(items, openSet)).toBe("rates");
    expect(findChapterInProgress(studied, openSet)).toBe("rates");
  });

  it("follows a lesson finished outside the open set after it opened", () => {
    const items = [
      lesson("rates-1", "rates"),
      lesson("rates-2", "rates"),
      lesson("powers-1", "numbers", after),
      lesson("powers-2", "numbers"),
    ];

    expect(findChapterInProgress(items, openSet)).toBe("numbers");
  });
});
