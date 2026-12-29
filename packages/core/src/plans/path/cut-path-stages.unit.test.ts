import { describe, expect, it } from "vitest";
import { type ChapterLesson, type ChapterOrder } from "./chapter-turns";
import { cutPathStages } from "./cut-path-stages";
import { type SavedStop } from "./opening-chapters";
import { listPathBlocks } from "./path-stages";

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
  order: Exclude<ChapterOrder, { kind: "exam" | "mixed" }> = LEARN,
  oneStage = false,
) {
  const path = cutPathStages({ items, oneStage, order, prerequisites: new Map(), saved });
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

const LEARN = { kind: "learn" } as const;

/** An instrument's path, the one that closes its blocks with a set to play. */
const PLAYS = { kind: "learn", plays: true } as const;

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

  it("keeps a company's plan in one stage with one fight, however late its lessons come", () => {
    const answer = chapter("a", 11);
    const opened = cut(answer.slice(0, 1), [], { kind: "learn" }, true);
    const saved = save(opened, "a:0:0");
    const path = cut(answer, saved, { kind: "learn" }, true);

    expect(groups(path)).toStrictEqual([3]);
    expect(path.blocks.map((block) => block.items.length)).toStrictEqual([4, 4, 3]);

    expect(path.blocks.map((block) => block.closer?.kind)).toStrictEqual([
      undefined,
      undefined,
      "boss",
    ]);

    expect(path.blocks[0]?.stage).toBe(opened.blocks[0]?.stage);
  });

  it("reads the same blocks back from the rows it saves, which nothing on them marks", () => {
    for (let size = 1; size <= 30; size += 1) {
      const items = [...chapter("a", size), ...chapter("b", 6), ...chapter("a", 3, 1)];
      const path = cut(items);

      const rows = path.blocks.flatMap(({ closer, items: own, stage }) =>
        [...own, ...(closer ? [closer] : [])].map((row) => ({
          chapterId: null,
          facts: null,
          id: row.key,
          kind: "lesson" as const,
          lessons: null,
          skillId: null,
          ...row,
          stage,
          stageId: null,
        })),
      );

      expect(
        listPathBlocks(rows).map(({ closer, lessons }) => [
          closer?.key,
          lessons.map((row) => row.key),
        ]),
      ).toStrictEqual(
        path.blocks.map(({ closer, items: own }) => [closer?.key, own.map((row) => row.key)]),
      );
    }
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

  it("keeps touched lessons and the fight together, ahead of lessons new to the plan", () => {
    const items = ["a", "b", "c", "d", "e", "f", "g", "h"].flatMap((id) => chapter(id, 4));
    const path = cut(items);
    const saved = save(path, "d:0:1");

    const rebuilt = cut(
      [
        ...chapter("new", 20),
        ...items.slice(4, 12),
        ...chapter("c", 5).slice(4),
        ...items.slice(12, 24),
        ...chapter("newer", 2),
      ],
      saved,
    );

    const fixed = rebuilt.blocks.filter((block) => block.stage === 2);

    expect(fixed).toStrictEqual(path.blocks.slice(3, 6).map((block) => ({ ...block, number: 2 })));
    expect(rebuilt.blocks[2]?.items.at(-1)?.key).toBe("c:0:4");
    expect(rebuilt.blocks[6]?.items[0]?.key).toBe("new:0:0");
    expect(cut(items, saved)).toStrictEqual(path);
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

  it("keeps a started stage whole and first when a lesson in it gains a new prerequisite", () => {
    const items = [...chapter("a", 4), ...chapter("b", 4)];
    const saved = save(cut(items), items[0]?.key);
    const input = { items: [...items, ...chapter("c", 3)], order: { kind: "learn" as const } };

    for (const before of [[], ["a"]]) {
      const prerequisites = new Map([
        ["b", ["c"]],
        ["c", before],
      ]);

      const path = cutPathStages({ ...input, prerequisites, saved });

      expect(path.blocks.flatMap((block) => block.items)).toStrictEqual([
        ...items,
        ...chapter("c", 3),
      ]);

      expect(path.blocks.map(({ closer, stage }) => [stage, closer?.kind])).toStrictEqual([
        [1, undefined],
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
    "opens on a started stage, and stays put, when a lesson in it now builds on a topic saved %s",
    (_, before, stages) => {
      const items = [...chapter("a", 8), ...chapter("z", 12), ...chapter("x", 4)];
      const prerequisites = new Map([["x", ["z"]]]);

      const refresh = (saved: SavedStop[]) =>
        cutPathStages({ items, order: { kind: "learn" }, prerequisites, saved });

      const path = refresh(save(cut(before), "a:0:0"));

      expect(path.blocks[0]?.items[0]?.key).toBe("a:0:0");
      expect(path.blocks.map((block) => block.stage)).toStrictEqual(stages);
      expect(refresh(save(path, "a:0:0"))).toStrictEqual(path);
    },
  );

  it("cuts back a started stage longer than any cut, past a practice under way", () => {
    const items = chapter("a", 28);
    const long = save(cut(items, [], PLAYS)).map((stop) => ({ ...stop, stage: 1 }));

    const blocks = (path: ReturnType<typeof cut>) =>
      path.blocks.filter((block) => block.stage === 1);

    const started = long.map((stop) => ({ ...stop, started: stop.key === "a:0:0" }));

    expect(blocks(cut(items, started, PLAYS))).toHaveLength(4);

    const practice = cut(items, [], PLAYS).blocks[3]?.closer?.key;
    const practicing = long.map((stop) => ({ ...stop, started: stop.key === practice }));
    const path = cut(items, practicing, PLAYS);

    expect(blocks(path)).toHaveLength(5);
    expect(path.blocks[3]?.closer?.key).toBe(practice);
  });

  it("opens on lesson 1 behind a finished block without taking that block's practice", () => {
    const items = ["a", "b", "c"].flatMap((id) => chapter(id, 4));
    const first = cut(items, [], PLAYS);

    const saved = save(first, "b:0:0").map((stop) =>
      stop.key.startsWith("a:") || stop.key === first.blocks[0]?.closer?.key
        ? { ...stop, status: "done" as const }
        : stop,
    );

    const studied = items.map((item) =>
      item.chapterId === "a" ? { ...item, status: "done" as const } : item,
    );

    const refresh = (stops: SavedStop[]) =>
      cutPathStages({
        items: studied,
        openingKey: "b:0:0",
        order: PLAYS,
        prerequisites: new Map(),
        saved: stops,
      });

    const once = refresh(saved);
    const twice = refresh(save(once, "b:0:0"));
    const closers = (path: ReturnType<typeof cut>) => path.blocks.map((block) => block.closer?.key);

    expect(once.blocks[0]?.items.map((item) => item.key)).toStrictEqual(
      chapter("b", 4).map((item) => item.key),
    );

    expect(closers(once)).toContain(first.blocks[0]?.closer?.key);
    expect(closers(twice)).toStrictEqual(closers(once));
  });

  it("places a single closer on the right block for each goal", () => {
    const items = [...chapter("a", 5), ...chapter("b", 9)];

    const keys = (order: Parameters<typeof cut>[2]) =>
      cut(items, [], order).blocks.map((block) => block.closer?.key);

    expect(keys({ kind: "learn" })).toStrictEqual([
      undefined,
      undefined,
      "boss:1",
      undefined,
      "boss:2",
    ]);

    expect(keys(PLAYS)).toStrictEqual([
      "practice:a:0:0",
      "practice:a:0:3",
      "practice:b:0:0",
      "practice:b:0:3",
      "practice:b:0:6",
    ]);

    expect(keys({ kind: "language" })).toStrictEqual([
      undefined,
      "checkpoint:a:0:3",
      undefined,
      undefined,
      "checkpoint:b:0:6",
    ]);

    expect(cut(items, [], { kind: "explain" }).blocks).toStrictEqual([
      { closer: null, items, number: null, stage: null },
    ]);
  });

  it("keeps a started closer after skips, and behind finished lessons exempts a new set to play but owes a new fight", () => {
    const items = chapter("a", 8);
    const skipped = items.map((item) => ({ ...item, status: "skipped" as const }));
    const path = cut(items, [], PLAYS);
    const saved = save(path, path.blocks[0]?.closer?.key);
    const result = cut(skipped.slice(1), saved, PLAYS);

    expect(result.blocks.map((block) => block.closer?.key)).toStrictEqual([
      "practice:a:0:0",
      undefined,
    ]);

    const statuses = (status: ChapterLesson["status"], order?: Parameters<typeof cut>[2]) =>
      cut(
        items.map((item) => ({ ...item, status })),
        [],
        order,
      ).blocks.map((block) => block.closer?.status);

    expect(statuses("done", PLAYS)).toStrictEqual(["testedOut", "testedOut"]);
    expect(statuses("done")).toStrictEqual([undefined, "todo"]);
    expect(statuses("testedOut")).toStrictEqual([undefined, "testedOut"]);
  });
});
