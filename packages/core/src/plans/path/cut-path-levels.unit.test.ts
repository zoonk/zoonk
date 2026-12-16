import { describe, expect, it } from "vitest";
import { type SavedStop } from "./chapter-in-hand";
import { type ChapterLesson } from "./chapter-turns";
import { cutPathLevels } from "./cut-path-levels";

function chapter(id: string, size: number): ChapterLesson[] {
  return Array.from({ length: size }, (_, i) => ({
    chapterId: id,
    key: `${id}:${i}`,
    lessons: null,
    phase: 0,
    skillId: id,
    status: "todo",
  }));
}

const defaults = {
  order: { kind: "learn" },
  prerequisites: new Map<string, string[]>(),
  saved: [],
} as const;

function cut(items: ChapterLesson[], saved: readonly SavedStop[] = []) {
  return cutPathLevels({ ...defaults, items, saved });
}

function lengths(items: ReturnType<typeof cut>) {
  return [...Map.groupBy(items, (item) => item.level).values()].map((level) => level.length);
}

describe(cutPathLevels, () => {
  it.each([
    [
      [6, 6, 6],
      [12, 6],
    ],
    [
      [6, 10, 6],
      [16, 6],
    ],
    [
      [6, 11, 6],
      [6, 11, 6],
    ],
    [
      [5, 12, 6],
      [17, 6],
    ],
    [[12, 5], [17]],
  ])("cuts whole chapters of sizes %j", (sizes, expected) => {
    expect(
      lengths(cut(sizes.flatMap((size, index) => chapter(String(index), size)))),
    ).toStrictEqual(expected);
  });

  it("numbers across stages but never joins their short levels, even for the same chapter", () => {
    const later = chapter("A", 4).map((item) => ({ ...item, key: `later:${item.key}`, phase: 1 }));

    expect(cut([...chapter("A", 2), ...later]).map((item) => item.level)).toStrictEqual([
      1, 1, 2, 2, 2, 2,
    ]);
  });

  it("counts studied and known lessons toward the target and leaves skips out", () => {
    const items = chapter("A", 12);
    const remaining = chapter("B", 6);

    const complete = [
      ...items.slice(0, 10),
      { ...items[10]!, status: "done" as const },
      { ...items[11]!, status: "testedOut" as const },
    ];

    expect(lengths(cut([...complete, ...chapter("next", 4), ...remaining]))).toStrictEqual([
      12, 10,
    ]);

    expect(
      lengths(
        cut([
          ...complete.slice(0, 11),
          { ...items[11]!, status: "skipped" },
          ...chapter("next", 4),
          ...remaining,
        ]),
      ),
    ).toStrictEqual([16, 6]);
  });

  it("fits an unoutlined topic as one chapter at its full estimate", () => {
    const topic = { ...chapter("topic", 1)[0]!, chapterId: null, lessons: 11 };

    expect(lengths(cut([...chapter("A", 6), topic, ...chapter("B", 6)]))).toStrictEqual([6, 1, 6]);
  });

  it("never closes a level between two dependent runs", () => {
    const items = [
      ...chapter("A", 12),
      ...chapter("B", 6),
      { ...chapter("A", 1)[0]!, key: "continuation", skillId: "after" },
    ];

    const prerequisites = new Map([
      ["B", ["A"]],
      ["after", ["B"]],
    ]);

    const path = cutPathLevels({ ...defaults, items, prerequisites });

    expect(path.map((item) => item.key)).toStrictEqual(items.map((item) => item.key));
    expect(lengths(path)).toStrictEqual([19]);
  });

  it("keeps a started level and its last chapter through removals, additions and a new cut around it", () => {
    const before = cut(["A", "B", "C", "D", "E", "F"].flatMap((id) => chapter(id, 6)));
    const saved = before.map((item) => ({ ...item, started: item.key === "C:1" }));

    const items = [
      ...chapter("A", 3),
      ...chapter("D", 5),
      ...chapter("B", 6),
      ...chapter("C", 14),
      ...chapter("G", 7),
      ...chapter("F", 6),
    ];

    const path = cut(items, saved);

    expect(lengths(path)).toStrictEqual([9, 19, 13]);

    expect(path.filter((item) => item.level === 2).map((item) => item.key)).toStrictEqual(
      [...chapter("C", 14), ...chapter("D", 5)].map((item) => item.key),
    );
  });

  it.each(["done", "skipped", "testedOut"] as const)(
    "keeps a level with a %s closer separate from a short new chapter",
    (status) => {
      const items = chapter("A", 7);
      const saved = [...cut(items), { ...items[0]!, key: "practice:A", level: 1, status }];
      const path = cut([...chapter("new", 2), ...items], saved);

      expect(lengths(path)).toStrictEqual([7, 2]);
      expect(path.at(-1)?.chapterId).toBe("new");
    },
  );

  it("keeps new prerequisites ahead of the whole started level they unlock", () => {
    const items = [...chapter("A", 6), ...chapter("B", 6)];
    const saved = cut(items).map((item) => ({ ...item, started: item.key === "A:0" }));

    const path = cutPathLevels({
      ...defaults,
      items: [...items, ...chapter("C", 3)],
      prerequisites: new Map([["B", ["C"]]]),
      saved,
    });

    expect(lengths(path)).toStrictEqual([3, 12]);
    expect(path[0]?.chapterId).toBe("C");
  });
});
