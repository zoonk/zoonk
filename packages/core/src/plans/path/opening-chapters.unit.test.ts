import { describe, expect, it } from "vitest";
import { type ChapterLesson } from "./chapter-turns";
import { cutPathStages } from "./cut-path-stages";
import { listOpeningChapters } from "./opening-chapters";

function stop(key: string, chapterId: string): ChapterLesson & { stageId: null } {
  return { chapterId, key, lessons: null, round: 1, skillId: null, stageId: null, status: "todo" };
}

const first = stop("rates-1", "rates");
const later = stop("powers-1", "numbers");

describe(listOpeningChapters, () => {
  it("never follows a lesson finished elsewhere past the first unfinished chapter", () => {
    const saved = [first, { ...later, status: "done" as const }, stop("powers-2", "numbers")];

    const path = cutPathStages({
      items: [saved[1]!, first, saved[2]!].map((item) => ({ ...item, lessons: null })),
      order: { kind: "learn" },
      prerequisites: new Map(),
      saved: saved.map((item) => ({ ...item, stageId: 1 })),
    });

    expect(listOpeningChapters({ saved })).toStrictEqual([]);

    expect(path.stages.flatMap((stage) => stage.items).map((item) => item.key)).toStrictEqual([
      "rates-1",
      "powers-1",
      "powers-2",
    ]);

    expect(
      listOpeningChapters({
        saved: [{ ...first, status: "done" }, stop("rates-2", "rates"), ...saved.slice(1)],
      }),
    ).toStrictEqual([
      { key: "chapter:rates", round: 1 },
      { key: "chapter:numbers", round: 1 },
    ]);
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

    expect(path.stages.flatMap((stage) => stage.items).map((item) => item.key)).toStrictEqual([
      "before",
      "rates-1",
      "powers-1",
    ]);
  });

  it("opens a first cut with the chapters already begun, which the next one repeats", () => {
    const done = (key: string, chapterId: string) => ({
      ...stop(key, chapterId),
      status: "done" as const,
    });

    const saved = [done("a-1", "a"), done("b-1", "b"), stop("b-2", "b"), stop("c-1", "c")];
    const rest = ["a-2", "a-3", "b-3"].map((key) => stop(key, key.slice(0, 1)));

    const added = ["z", "y"].flatMap((id) =>
      Array.from({ length: 8 }, (_, index) => stop(`${id}-${index}`, id)),
    );

    const items = [...added, ...saved, ...rest].map((item) => ({ ...item, lessons: null }));

    const input = { items, order: { kind: "language" } as const, prerequisites: new Map() };
    const path = cutPathStages({ ...input, saved });

    const again = cutPathStages({
      ...input,
      maxStage: path.maxStage,
      saved: path.stages.flatMap(({ closer, id: stageId, items: rows }) => [
        ...rows.map((item) => ({ ...item, stageId })),
        ...(closer ? [{ ...closer, stageId }] : []),
      ]),
    });

    expect(path.stages.slice(0, 3).map((stage) => stage.items.map(({ key }) => key))).toStrictEqual(
      [["a-1", "a-2"], ["a-3"], ["b-1", "b-2", "b-3"]],
    );

    expect(again.stages.map(({ id, items: rows }) => [id, rows])).toStrictEqual(
      path.stages.map(({ id, items: rows }) => [id, rows]),
    );
  });
});
