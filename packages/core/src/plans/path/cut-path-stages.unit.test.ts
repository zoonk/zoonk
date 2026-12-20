import { describe, expect, it } from "vitest";
import { type ChapterLesson, type ChapterOrder } from "./chapter-turns";
import { cutPathStages } from "./cut-path-stages";
import { type SavedStop } from "./opening-chapters";

function chapter(id: string, size: number, round = 0): ChapterLesson[] {
  return Array.from({ length: size }, (_, index) => ({
    chapterId: id,
    key: `${id}:${round}:${index}`,
    lessons: null,
    round,
    skillId: id,
    status: "todo",
  }));
}

const writtenKeys = (rows: ChapterLesson[]) =>
  rows
    .filter((item) => item.lessons === null)
    .map((item) => item.key)
    .toSorted();

const counts = (rows: ChapterLesson[]) => rows.reduce((sum, item) => sum + (item.lessons ?? 1), 0);

function cut(
  items: ChapterLesson[],
  saved: SavedStop[] = [],
  kind: Exclude<ChapterOrder["kind"], "exam"> = "learn",
) {
  const path = cutPathStages({ items, order: { kind }, prerequisites: new Map(), saved });
  const lessons = path.blocks.flatMap((block) => block.items);

  expect(writtenKeys(lessons)).toStrictEqual(writtenKeys(items));
  expect(counts(lessons)).toBe(counts(items));

  return path;
}

function save(path: ReturnType<typeof cut>, started?: string): SavedStop[] {
  return path.blocks.flatMap(({ items, stage, closer }) =>
    [...items, ...(closer ? [closer] : [])].map((item) => ({
      ...item,
      stage,
      started: item.key === started,
    })),
  );
}

function groups(path: ReturnType<typeof cut>) {
  return [...Map.groupBy(path.blocks, (block) => block.stage).values()].map(
    (blocks) => blocks.length,
  );
}

describe(cutPathStages, () => {
  it("balances visits without dropping a lesson at either edge", () => {
    for (let size = 1; size <= 13; size += 1) {
      const blocks = cut(chapter("a", size)).blocks.map((block) => block.items.length);

      expect(blocks).toHaveLength(Math.ceil(size / 4));
      expect(blocks).toStrictEqual(blocks.toSorted((a, b) => b - a));
      expect(Math.max(...blocks) - Math.min(...blocks)).toBeLessThanOrEqual(1);
    }
  });

  it("merges adjacent visits across rounds and only absorbs a lone tail at the same Library level", () => {
    const items = [...chapter("a", 3, 1), ...chapter("a", 2)];

    expect(cut(items).blocks.map((block) => block.items.map((item) => item.round))).toStrictEqual([
      [0, 0, 1],
      [1, 1],
    ]);

    const first = chapter("b", 12).map((item) => ({ ...item, courseLevel: 0 }));
    const next = chapter("c", 4, 1).map((item) => ({ ...item, courseLevel: 1 }));

    expect(groups(cut([...first, ...next]))).toStrictEqual([3, 1]);

    expect(groups(cut(chapter("b", 16)))).toStrictEqual([4]);
    expect(groups(cut(chapter("b", 20)))).toStrictEqual([3, 2]);
  });

  it("does not bind the intervening rounds to a returning chapter", () => {
    const items = [
      ...chapter("A", 4),
      ...["B", "C", "D", "E"].flatMap((id) => chapter(id, 12, 1)),
      ...chapter("A", 4, 2),
    ];

    const path = cut(items);

    expect(groups(path)).toStrictEqual([3, 3, 3, 3, 2]);
    expect(path.blocks.flatMap((block) => block.items)).toStrictEqual(items);
    expect(cut(items, save(path))).toStrictEqual(path);
  });

  it("puts the stage the learner is in first, the lessons they skipped past after it, and stays put", () => {
    const items = ["a", "b", "c", "d", "e", "f", "g", "h"].flatMap((id) => chapter(id, 4));
    const saved = save(cut(items), "d:0:1");
    const rebuilt = cut([...chapter("new", 20), ...items], saved);
    const [lead] = groups(rebuilt);

    expect(lead).toBe(3);

    expect(
      rebuilt.blocks
        .slice(0, 3)
        .map(({ closer, items: rows, number, stage }) => [
          stage,
          number,
          rows.map((row) => row.key).join(","),
          closer?.kind,
        ]),
    ).toStrictEqual([
      [2, 1, "d:0:1,d:0:2,d:0:3", "practice"],
      [2, 1, "e:0:0,e:0:1,e:0:2,e:0:3", "practice"],
      [2, 1, "f:0:0,f:0:1,f:0:2,f:0:3", "boss"],
    ]);

    expect(rebuilt.blocks[3]?.items.map((item) => item.key)).toStrictEqual(["d:0:0"]);
    expect(rebuilt.blocks[4]?.items[0]?.key).toBe("new:0:0");

    const again = cut([...chapter("new", 20), ...items], save(rebuilt, "d:0:1"));

    expect(again).toStrictEqual(rebuilt);
  });

  it("uses the first lesson's saved id once, then advances beyond even a removed stage", () => {
    const items = chapter("a", 24);
    const before = cut(items);
    const saved = save(before).map((stop) => ({ ...stop, stage: 7 }));

    const path = cutPathStages({
      items,
      maxStage: 9,
      order: { kind: "learn" },
      prerequisites: new Map(),
      saved,
    });

    expect(path.blocks.map((block) => block.stage)).toStrictEqual([7, 7, 7, 10, 10, 10]);
    expect(path.maxStage).toBe(10);
    expect(cut(items, save(path))).toStrictEqual(path);
  });

  it("fills just the remaining block of the started stage when a topic is outlined", () => {
    const start = chapter("start", 8);
    const topic = { ...chapter("t", 1)[0]!, chapterId: null, key: "skill:t", lessons: 9 };
    const path = cut([...start, topic]);
    const saved = save(path, start[0]?.key);

    expect(
      path.blocks
        .slice(2)
        .flatMap((block) =>
          block.items.map(({ key, lessons, offset, skillId }) => [key, lessons, offset, skillId]),
        ),
    ).toStrictEqual([
      ["skill:t#0", 3, 0, "t"],
      ["skill:t#3", 3, 3, "t"],
      ["skill:t#6", 3, 6, "t"],
    ]);

    expect(cut([...start, topic], saved)).toStrictEqual(path);

    const outlined = cut([...start, ...chapter("t", 11)], saved);

    expect(groups(outlined)).toStrictEqual([3, 2]);
    expect(outlined.blocks[2]?.items).toStrictEqual(chapter("t", 4));
    expect(outlined.blocks[2]?.stage).toBe(1);
    expect(outlined.blocks[3]?.items[0]?.key).toBe("t:0:4");
  });

  it("keeps a started stage first and its size when a lesson ahead in it gains a new prerequisite", () => {
    const items = [...chapter("a", 4), ...chapter("b", 4)];
    const saved = save(cut(items), items[0]?.key);
    const prerequisites = new Map([["b", ["c"]]]);
    const input = { items: [...items, ...chapter("c", 3)], order: { kind: "learn" as const } };

    for (const before of [[], ["a"]]) {
      prerequisites.set("c", before);
      const path = cutPathStages({ ...input, prerequisites, saved });

      expect(path.blocks.flatMap((block) => block.items)).toStrictEqual([
        ...chapter("a", 4),
        ...chapter("c", 3),
        ...chapter("b", 4),
      ]);

      expect(path.blocks.map(({ closer, stage }) => [stage, closer?.kind])).toStrictEqual([
        [1, "practice"],
        [1, "boss"],
        [2, "boss"],
      ]);
    }
  });

  it.each([
    ["after it", [...chapter("a", 8), ...chapter("x", 4), ...chapter("z", 12)], [1, 1, 1, 2, 2, 2]],
    [
      "before it",
      [...chapter("z", 12), ...chapter("a", 8), ...chapter("x", 4)],
      [2, 2, 2, 1, 1, 1],
    ],
  ])(
    "opens on a started stage, refilled, when a lesson ahead in it now builds on a topic saved %s",
    (_, before, stages) => {
      const saved = save(cut(before), "a:0:0");
      const items = [...chapter("a", 8), ...chapter("z", 12), ...chapter("x", 4)];

      const path = cutPathStages({
        items,
        order: { kind: "learn" },
        prerequisites: new Map([["x", ["z"]]]),
        saved,
      });

      expect(path.blocks.flatMap((block) => block.items)).toStrictEqual(items);
      expect(path.blocks.map((block) => block.stage)).toStrictEqual(stages);
    },
  );

  it("keeps a started practice when the lessons after it leave its stage", () => {
    const studied = chapter("a", 4).map((item) => ({ ...item, status: "done" as const }));
    const before = cut([...studied, ...chapter("b", 8)]);
    const practice = before.blocks[0]?.closer?.key;

    const saved = save(before).map((stop) => ({ ...stop, started: stop.key === practice }));

    const path = cutPathStages({
      items: [...studied, ...chapter("c", 4), ...chapter("b", 8)],
      order: { kind: "learn" },
      prerequisites: new Map([["b", ["c"]]]),
      saved,
    });

    expect(path.blocks[0]?.closer?.key).toBe(practice);
    expect(path.blocks[1]?.items[0]?.key).toBe("c:0:0");
  });

  it("places a single closer on the right block for each goal", () => {
    const items = [...chapter("a", 5), ...chapter("b", 9)];

    const keys = (kind: "learn" | "language" | "explain") =>
      cut(items, [], kind).blocks.map((block) => block.closer?.key);

    expect(keys("learn")).toStrictEqual([
      "practice:a:0:0",
      "practice:a:0:3",
      "boss:1",
      "practice:b:0:3",
      "boss:2",
    ]);

    expect(keys("language")).toStrictEqual([
      "practice:a:0:0",
      "checkpoint:a:0:3",
      "practice:b:0:0",
      "practice:b:0:3",
      "checkpoint:b:0:6",
    ]);

    expect(cut(items, [], "explain").blocks).toStrictEqual([
      { closer: null, items, number: null, stage: null },
    ]);
  });

  it("keeps a started closer after skips, and behind finished lessons exempts a new practice but owes a new fight", () => {
    const items = chapter("a", 8);
    const skipped = items.map((item) => ({ ...item, status: "skipped" as const }));
    const path = cut(items);
    const saved = save(path, path.blocks[0]?.closer?.key);
    const result = cut(skipped.slice(1), saved);

    expect(result.blocks.map((block) => block.closer?.key)).toStrictEqual([
      "practice:a:0:0",
      undefined,
    ]);

    expect(
      cut(items.map((item) => ({ ...item, status: "done" }))).blocks.map(
        (block) => block.closer?.status,
      ),
    ).toStrictEqual(["testedOut", "todo"]);

    expect(
      cut(items.map((item) => ({ ...item, status: "testedOut" }))).blocks.map(
        (block) => block.closer?.status,
      ),
    ).toStrictEqual(["testedOut", "testedOut"]);
  });
});
