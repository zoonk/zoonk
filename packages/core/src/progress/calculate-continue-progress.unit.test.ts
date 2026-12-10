import { describe, expect, it } from "vitest";
import {
  type CourseContinueProgressChapter,
  calculateCourseContinueProgressPercent,
} from "./calculate-continue-progress";

describe(calculateCourseContinueProgressPercent, () => {
  it.each([
    [199, 200, 99],
    [1, 300, 1],
    [0, 0, null],
  ] as const)(
    "reports %s of %s lessons as %s percent",
    (completedLessons, totalLessons, percent) => {
      expect(
        calculateCourseContinueProgressPercent({
          chapters: [{ completedLessons, outlineStatus: "completed", totalLessons }],
        }),
      ).toBe(percent);
    },
  );

  it("estimates missing chapters from generated chapter lesson counts", () => {
    expect(
      calculateCourseContinueProgressPercent({
        chapters: [
          { completedLessons: 1, outlineStatus: "completed", totalLessons: 3 },
          { completedLessons: 1, outlineStatus: "completed", totalLessons: 2 },
          { completedLessons: 0, outlineStatus: "pending", totalLessons: 0 },
        ],
      }),
    ).toBe(25);
  });

  it("never estimates below the lesson rows that already exist", () => {
    const chapters: CourseContinueProgressChapter[] = [
      { completedLessons: 1, outlineStatus: "completed", totalLessons: 1 },
      { completedLessons: 0, outlineStatus: "pending", totalLessons: 4 },
    ];

    expect(calculateCourseContinueProgressPercent({ chapters })).toBe(20);
  });
});
