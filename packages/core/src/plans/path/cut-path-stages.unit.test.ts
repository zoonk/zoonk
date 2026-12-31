import { describe, expect, it } from "vitest";
import { type ChapterLesson, type ChapterOrder } from "./chapter-turns";
import { cutPathStages } from "./cut-path-stages";
import { type SavedStop } from "./opening-chapters";

type Order = Exclude<ChapterOrder, { kind: "exam" | "mixed" }>;

const LEARN = { kind: "learn" } as const;

/** An instrument's path, the one that closes its stages with a set to play. */
const PLAYS = { kind: "learn", plays: true } as const;
const LANGUAGE = { kind: "language" } as const;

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

function topic(id: string, lessons: number): ChapterLesson {
  return { chapterId: null, key: `skill:${id}`, lessons, round: 0, skillId: id, status: "todo" };
}

const count = (rows: readonly ChapterLesson[]) =>
  rows.reduce((sum, item) => sum + (item.lessons ?? 1), 0);

function cut(
  items: ChapterLesson[],
  saved: SavedStop[] = [],
  order: Order = LEARN,
  input: { maxStage?: number; oneFight?: boolean; openingKey?: string } = {},
) {
  const path = cutPathStages({ ...input, items, order, prerequisites: new Map(), saved });
  const lessons = path.stages.flatMap((stage) => stage.items);

  expect(count(lessons)).toBe(count(items));

  return path;
}

type Path = ReturnType<typeof cut>;

function save(path: Path, started?: string): SavedStop[] {
  return path.stages.flatMap(({ closer, id, items }) =>
    [...items, ...(closer ? [closer] : [])].map((item) => ({
      ...item,
      stageId: id,
      started: item.key === started,
    })),
  );
}

const sizes = ({ stages }: Path) => stages.map((stage) => count(stage.items));
const ids = ({ stages }: Path) => stages.map((stage) => stage.id);
const closers = ({ stages }: Path) => stages.map((stage) => stage.closer?.key);

/** How many stages each closer comes after. */
function groups({ stages }: Path): number[] {
  const ends = stages.flatMap((stage, index) => (stage.closer ? [index + 1] : []));
  return ends.map((end, index) => end - (ends[index - 1] ?? 0));
}

function cutTwos(chapters: number): Path {
  return cut(Array.from({ length: chapters }, (_, index) => chapter(`c${index}`, 2)).flat());
}

/** Where a language's calls land, as the stage's number and its unit. */
function called(...units: [string, number][]): string[] {
  const items = units.flatMap(([id, size]) => chapter(id, size));

  return cut(items, [], LANGUAGE).stages.flatMap(({ closer, items: [first] }, index) =>
    closer ? [`${index + 1}:${first?.chapterId}`] : [],
  );
}

describe(cutPathStages, () => {
  it("opens a plan on two lessons and balances the rest of the visit", () => {
    expect([1, 2, 3, 4, 6, 7, 11].map((size) => sizes(cut(chapter("a", size))))).toStrictEqual([
      [1],
      [2],
      [2, 1],
      [2, 2],
      [2, 4],
      [2, 3, 2],
      [2, 3, 3, 3],
    ]);

    expect(sizes(cut([...chapter("a", 1), ...chapter("b", 5)]))).toStrictEqual([1, 3, 2]);
  });

  it("puts a fight after every third stage and at the end, where a lone last stage joins the group", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((total) => groups(cutTwos(total)))).toStrictEqual([
      [1],
      [2],
      [3],
      [4],
      [3, 2],
      [3, 3],
      [3, 4],
    ]);
  });

  it("ends each course level in a fight", () => {
    const first = chapter("a", 4).map((item) => ({ ...item, courseLevel: 0 }));
    const next = chapter("b", 4, 1).map((item) => ({ ...item, courseLevel: 1 }));

    expect(closers(cut([...first, ...next]))).toStrictEqual([undefined, "boss:2", "boss:3"]);
  });

  it("names a fight by the stage it follows", () => {
    const path = cut(chapter("a", 22));

    expect(ids(path)).toStrictEqual([1, 2, 3, 4, 5, 6]);

    expect(closers(path)).toStrictEqual([
      undefined,
      undefined,
      "boss:3",
      undefined,
      undefined,
      "boss:6",
    ]);
  });

  describe("a language", () => {
    it("calls after every third stage, on the unit that stage teaches", () => {
      expect(called(["a", 4], ["b", 4], ["c", 4], ["d", 4], ["e", 4])).toStrictEqual([
        "3:b",
        "6:e",
      ]);
    });

    it("never calls twice in one visit to a unit: the call waits for the next unit's first stage", () => {
      expect(called(["a", 22], ["b", 12])).toStrictEqual(["3:a", "9:b"]);
    });

    it("has the last call at the end when the last unit was just called on", () => {
      expect(called(["a", 4], ["b", 12])).toStrictEqual(["5:b"]);
      expect(called(["a", 30])).toStrictEqual(["8:a"]);
    });

    it("calls after every third stage of a topic nobody outlined, then by its units once they're written", () => {
      const start = chapter("a", 8);
      const path = cut([...start, topic("t", 40)], [], LANGUAGE);

      expect(groups(path)).toStrictEqual([3, 3, 3, 4]);

      const units = [...chapter("u", 20), ...chapter("v", 8), ...chapter("w", 12)];
      const outlined = cut([...start, ...units], save(path, "a:0:0"), LANGUAGE);

      expect(closers(outlined).flatMap((key) => key ?? [])).toStrictEqual([
        "checkpoint:a:0:5",
        "checkpoint:u:0:8",
        "checkpoint:v:0:0",
        "checkpoint:w:0:8",
      ]);
    });

    it("has no second call for a unit that grew after its call", () => {
      const path = cut(chapter("a", 10), [], LANGUAGE);
      const done = save(path).map((stop) => ({ ...stop, status: "done" as const }));

      const grown = chapter("a", 18).map((item, index) =>
        index < 10 ? { ...item, status: "done" as const } : item,
      );

      expect(closers(cut(grown, done, LANGUAGE))).toStrictEqual([
        undefined,
        undefined,
        "checkpoint:a:0:6",
        undefined,
        undefined,
      ]);
    });
  });

  it("closes every stage of an instrument with its set, and a company's plan with one fight", () => {
    const items = [...chapter("a", 5), ...chapter("b", 9)];

    expect(closers(cut(items, [], PLAYS))).toStrictEqual([
      "practice:a:0:0",
      "practice:a:0:2",
      "practice:b:0:0",
      "practice:b:0:3",
      "practice:b:0:6",
    ]);

    expect(groups(cut(items, [], LEARN, { oneFight: true }))).toStrictEqual([5]);
  });

  it("has no stages for a quick explanation", () => {
    const items = chapter("a", 5);

    expect(cut(items, [], { kind: "explain" }).stages).toStrictEqual([
      { closer: null, id: null, items },
    ]);
  });

  it("keeps a company's one fight at the end, however late its lessons come", () => {
    const answer = chapter("a", 11);
    const opened = cut(answer.slice(0, 1), [], LEARN, { oneFight: true });
    const path = cut(answer, save(opened, "a:0:0"), LEARN, { oneFight: true });

    expect(sizes(path)).toStrictEqual([2, 3, 3, 3]);
    expect(closers(path)).toStrictEqual([undefined, undefined, undefined, "boss:4"]);
    expect(path.stages[0]?.id).toBe(opened.stages[0]?.id);
    expect(path.stages.at(-1)?.closer?.savedKey).toBe("boss:1");
  });

  it("comes out the same from what it saved, started or not", () => {
    const items = [
      ...chapter("A", 4),
      ...["B", "C", "D"].flatMap((id) => chapter(id, 11, 1)),
      ...chapter("A", 4, 2),
    ];

    for (const order of [LEARN, PLAYS, LANGUAGE]) {
      const path = cut(items, [], order);

      for (const started of [undefined, "A:0:0", "C:1:5"]) {
        const again = cut(items, save(path, started), order);

        expect(
          again.stages.map((stage) => [stage.id, stage.items, stage.closer?.key]),
        ).toStrictEqual(path.stages.map((stage) => [stage.id, stage.items, stage.closer?.key]));
      }
    }
  });

  it("keeps a begun group whole with its fight, whatever its size, ahead of lessons new to the plan", () => {
    const items = ["a", "b", "c", "d", "e"].flatMap((id) => chapter(id, 4));
    const saved = save(cut(items), "a:0:1");
    const long = saved.filter((stop) => stop.key !== "boss:3");

    const path = cut([...chapter("new", 12), ...items], long);

    expect(path.stages.slice(0, 6).flatMap((stage) => stage.items)).toStrictEqual(items);

    expect(closers(path).slice(0, 6)).toStrictEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      "boss:6",
    ]);

    expect(path.stages[6]?.items[0]?.key).toBe("new:0:0");
  });

  it("keeps a won fight's id when the topic of the stage it follows turns out shorter", () => {
    const items = [...chapter("a", 4), topic("t", 4)];
    const saved = save(cut(items)).map((stop) => ({ ...stop, status: "done" as const }));
    const studied = chapter("a", 4).map((item) => ({ ...item, status: "done" as const }));

    const path = cut(studied, saved);

    expect(ids(path)).toStrictEqual([1, 3]);
    expect(path.stages.at(-1)?.closer).toMatchObject({ key: "boss:3", status: "done" });
  });

  it("uses a stage's saved id once, then advances beyond even a removed stage", () => {
    const items = chapter("a", 14);
    const saved = save(cut(items)).map((stop) => ({ ...stop, stageId: 7 }));
    const path = cut(items, saved, LEARN, { maxStage: 9 });

    expect(ids(path)).toStrictEqual([7, 10, 11, 12]);
    expect(path.maxStage).toBe(12);
  });

  it("fills a started group's places with a topic's own lessons once it's outlined", () => {
    const start = chapter("start", 6);
    const path = cut([...start, topic("t", 9)]);

    expect(
      path.stages.slice(2).flatMap(({ items }) => items.map(({ key, lessons }) => [key, lessons])),
    ).toStrictEqual([
      ["skill:t#0", 3],
      ["skill:t#3", 3],
      ["skill:t#6", 3],
    ]);

    const outlined = cut([...start, ...chapter("t", 11)], save(path, "start:0:0"));

    expect(ids(outlined).slice(0, 3)).toStrictEqual(ids(path).slice(0, 3));
    expect(outlined.stages[2]?.items).toStrictEqual(chapter("t", 3));
    expect(closers(outlined)[2]).toBe("boss:3");
    expect(sizes(outlined).slice(3)).toStrictEqual([4, 4]);
  });

  it("splits a started group's place that turns out to hold two units, and closes it where it did", () => {
    const start = chapter("start", 6);
    const path = cut([...start, topic("t", 4)], [], LANGUAGE);

    const [first, second] = ["u", "v"].map((id) =>
      chapter(id, 2).map((lesson) => ({ ...lesson, skillId: "t" })),
    );

    const units = [...(first ?? []), ...(second ?? [])];
    const outlined = cut([...start, ...units], save(path, "start:0:0"), LANGUAGE);

    expect(ids(path)).toStrictEqual([1, 2, 3]);
    expect(ids(outlined)).toStrictEqual([1, 2, 3, 4]);
    expect(outlined.stages.slice(2).map(({ items }) => items)).toStrictEqual([first, second]);

    expect(outlined.stages.map(({ closer }) => closer?.chapterId)).toStrictEqual([
      undefined,
      undefined,
      undefined,
      "v",
    ]);
  });

  it.each([
    ["after it", [...chapter("a", 6), ...chapter("x", 4), ...chapter("z", 12)]],
    ["before it", [...chapter("z", 10), ...chapter("a", 6), ...chapter("x", 4)]],
  ])(
    "opens on a started group, and stays put, when a lesson in it now builds on a topic saved %s",
    (_, before) => {
      const size = before.filter(({ chapterId }) => chapterId === "z").length;
      const items = [...chapter("a", 6), ...chapter("z", size), ...chapter("x", 4)];
      const prerequisites = new Map([["x", ["z"]]]);

      const refresh = (saved: SavedStop[]) =>
        cutPathStages({ items, order: LEARN, prerequisites, saved });

      const path = refresh(save(cut(before), "a:0:0"));

      expect(path.stages[0]?.items[0]?.key).toBe("a:0:0");
      expect(ids(refresh(save(path, "a:0:0")))).toStrictEqual(ids(path));
      expect(closers(refresh(save(path, "a:0:0")))).toStrictEqual(closers(path));
    },
  );

  it("opens on lesson 1 behind a finished stage without taking that stage's set to play", () => {
    const items = ["a", "b", "c"].flatMap((id) => chapter(id, 2));
    const first = cut(items, [], PLAYS);
    const finished = new Set(["a:0:0", "a:0:1", "practice:a:0:0"]);

    const saved = save(first, "b:0:0").map((stop) =>
      finished.has(stop.key) ? { ...stop, status: "done" as const } : stop,
    );

    const studied = items.map((item) =>
      finished.has(item.key) ? { ...item, status: "done" as const } : item,
    );

    const once = cut(studied, saved, PLAYS, { openingKey: "b:0:0" });
    const twice = cut(studied, save(once, "b:0:0"), PLAYS, { openingKey: "b:0:0" });

    expect(once.stages.flatMap(({ closer }) => closer ?? [])).toContainEqual(
      expect.objectContaining({ key: "practice:a:0:0", status: "done" }),
    );

    expect(closers(twice)).toStrictEqual(closers(once));
  });

  it("keeps a started closer after skips, and behind finished lessons exempts a new set to play but owes a new fight", () => {
    const items = chapter("a", 6);
    const skipped = items.map((item) => ({ ...item, status: "skipped" as const }));
    const path = cut(items, [], PLAYS);
    const result = cut(skipped, save(path, "practice:a:0:0"), PLAYS);

    expect(closers(result)).toStrictEqual(["practice:a:0:0", undefined]);
    expect(closers(cut(skipped))).toStrictEqual([undefined, undefined]);

    const statuses = (status: ChapterLesson["status"], order?: Order) =>
      cut(
        items.map((item) => ({ ...item, status })),
        [],
        order,
      ).stages.map(({ closer }) => closer?.status);

    expect(statuses("done", PLAYS)).toStrictEqual(["testedOut", "testedOut"]);
    expect(statuses("done")).toStrictEqual([undefined, "todo"]);
    expect(statuses("testedOut")).toStrictEqual([undefined, "testedOut"]);
  });

  it("has a fight ask about a whole group, a skipped stage in it left out", () => {
    const items = [
      ...chapter("a", 2).map((item) => ({ ...item, status: "done" as const })),
      ...chapter("b", 2).map((item) => ({ ...item, status: "skipped" as const })),
      ...chapter("c", 2),
    ];

    expect(closers(cut(items))).toStrictEqual([undefined, undefined, "boss:3"]);
  });
});
