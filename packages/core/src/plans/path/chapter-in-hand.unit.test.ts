import { describe, expect, it } from "vitest";
import { type SavedLesson, findChapterInHand } from "./chapter-in-hand";
import { cutPathStages } from "./cut-path-stages";

function stop(key: string, chapterId: string): SavedLesson & { stage: null } {
  return { chapterId, key, lessons: null, round: 1, skillId: null, stage: null, status: "todo" };
}

const first = stop("rates-1", "rates");
const later = stop("powers-1", "numbers");

describe(findChapterInHand, () => {
  it("never follows a lesson finished elsewhere past the first unfinished chapter", () => {
    const saved = [first, { ...later, status: "done" as const }, stop("powers-2", "numbers")];

    const path = cutPathStages({
      items: [saved[1]!, first, saved[2]!].map((item) => ({ ...item, lessons: null })),
      order: { kind: "learn" },
      prerequisites: new Map(),
      saved: saved.map((item) => ({ ...item, stage: 1 })),
    });

    expect(findChapterInHand(saved)).toBeNull();

    expect(path.blocks.flatMap((block) => block.items).map((item) => item.key)).toStrictEqual([
      "rates-1",
      "powers-1",
      "powers-2",
    ]);

    expect(
      findChapterInHand([
        { ...first, status: "done" },
        stop("rates-2", "rates"),
        ...saved.slice(1),
      ]),
    ).toStrictEqual({ key: "chapter:rates", round: 1 });
  });

  it("keeps a started chapter first in its own stage through a rebuild", () => {
    const saved = [{ ...first, started: true }, later];

    const items = [{ ...stop("before", "intro"), round: 0 }, later, first].map((item) => ({
      ...item,
      lessons: null,
    }));

    const path = cutPathStages({
      items,
      order: { kind: "learn" },
      prerequisites: new Map(),
      saved,
    });

    expect(path.blocks.flatMap((block) => block.items).map((item) => item.key)).toStrictEqual([
      "before",
      "rates-1",
      "powers-1",
    ]);
  });
});
