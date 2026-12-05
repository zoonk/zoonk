import { describe, expect, it } from "vitest";
import { getFoldedRows, getLessonAgainId, splitTodayQueue } from "./today-queue";

describe(splitTodayQueue, () => {
  it("keeps pending lessons before a later active block out of the done fold", () => {
    const blocks = [
      { position: 0, status: "completed" },
      { position: 1, status: "pending" },
      { position: 2, status: "pending" },
      { position: 3, status: "active" },
      { position: 4, status: "skipped" },
      { position: 5, status: "completed" },
      { position: 6, status: "pending" },
    ] as const;

    const queue = splitTodayQueue({ blocks, nextPosition: 3 });

    expect(queue.done.map((block) => block.position)).toStrictEqual([0, 4, 5]);
    expect(queue.before.map((block) => block.position)).toStrictEqual([1, 2]);
    expect(queue.after.map((block) => block.position)).toStrictEqual([6]);
  });

  it("keeps all unfinished blocks after the first next block", () => {
    const blocks = [
      { position: 0, status: "pending" },
      { position: 1, status: "pending" },
    ] as const;

    expect(splitTodayQueue({ blocks, nextPosition: 0 })).toStrictEqual({
      after: [blocks[1]],
      before: [],
      done: [],
    });
  });
});

describe("a day without a next block", () => {
  it("folds its finished blocks and leaves the rest after them", () => {
    const blocks = [
      { position: 0, status: "completed" },
      { position: 1, status: "pending" },
      { position: 2, status: "skipped" },
    ] as const;

    expect(splitTodayQueue({ blocks, nextPosition: null })).toStrictEqual({
      after: [blocks[1]],
      before: [],
      done: [blocks[0], blocks[2]],
    });
  });
});

describe(getLessonAgainId, () => {
  it("opens a finished lesson again", () => {
    expect(getLessonAgainId({ kind: "learn", lessonId: "lesson-1", status: "completed" })).toBe(
      "lesson-1",
    );
  });

  it.each([
    { kind: "learn", lessonId: "lesson-1", status: "skipped" },
    { kind: "learn", lessonId: null, status: "completed" },
    { kind: "review", lessonId: "lesson-1", status: "completed" },
  ] as const)("keeps $kind ($status) closed", (block) => {
    expect(getLessonAgainId(block)).toBeNull();
  });
});

describe(getFoldedRows, () => {
  const lesson = { kind: "learn" } as const;
  const review = { kind: "review" } as const;

  it("names the folded rows lessons when every one is a lesson", () => {
    const after = [lesson, lesson, lesson, lesson, lesson, lesson];

    expect(getFoldedRows({ after, lessonsAhead: false })).toStrictEqual({
      count: 2,
      folds: true,
      lessonsOnly: true,
      shown: 4,
    });
  });

  it("shows a single row past the first few instead of folding it", () => {
    expect(
      getFoldedRows({ after: [lesson, lesson, lesson, lesson, review], lessonsAhead: false }),
    ).toMatchObject({ folds: false, shown: 5 });

    expect(
      getFoldedRows({ after: [lesson, lesson, lesson, lesson], lessonsAhead: true }),
    ).toMatchObject({ folds: false, shown: 4 });
  });
});
