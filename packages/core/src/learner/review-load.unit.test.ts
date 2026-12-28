import { describe, expect, it } from "vitest";
import { type SkillMemory } from "./fsrs-scheduler";
import { orderReviews } from "./review-load";

function candidate({
  due,
  lastReviewedAt,
  skillId,
  stability = 3,
}: {
  due: string;
  lastReviewedAt: string;
  skillId: string;
  stability?: number;
}) {
  const memory: SkillMemory = {
    difficulty: 5,
    due: new Date(due),
    lapses: 0,
    lastReviewedAt: new Date(lastReviewedAt),
    recallDays: 0,
    reps: 2,
    stability,
    state: "learning",
  };

  return { memory, skillId };
}

describe(orderReviews, () => {
  const until = new Date("2026-09-10T03:00:00Z");

  it("puts due skills most at risk first, then the ones not due yet", () => {
    const candidates = [
      candidate({
        due: "2026-09-09T03:00:00Z",
        lastReviewedAt: "2026-09-06T12:00:00Z",
        skillId: "recent",
      }),
      candidate({
        due: "2026-09-03T03:00:00Z",
        lastReviewedAt: "2026-08-20T12:00:00Z",
        skillId: "oldest",
      }),
      candidate({
        due: "2026-09-12T03:00:00Z",
        lastReviewedAt: "2026-09-08T12:00:00Z",
        skillId: "notDue",
      }),
      candidate({
        due: "2026-09-05T03:00:00Z",
        lastReviewedAt: "2026-08-30T12:00:00Z",
        skillId: "middle",
      }),
    ];

    const ordered = orderReviews({ candidates, until });

    expect(ordered.map(({ due, skillId }) => [skillId, due])).toStrictEqual([
      ["oldest", true],
      ["middle", true],
      ["recent", true],
      ["notDue", false],
    ]);
  });
});
