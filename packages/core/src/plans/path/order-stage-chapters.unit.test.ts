import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type ChapterLesson, type ChapterOrder, chapterKey } from "./chapter-turns";
import { cutPathStages } from "./cut-path-stages";
import { orderStageChapters } from "./order-stage-chapters";

function lesson(key: string, chapterId: string | null, skillId = key): ChapterLesson {
  return { chapterId, key, lessons: null, round: 0, skillId, status: "todo" };
}

function exam(items: ChapterLesson[]): ChapterOrder {
  const skills = items.map(({ skillId, chapterId }) => ({
    area: chapterId === "A" || chapterId === "C" ? "math" : "biology",
    beyondNotice: false,
    focused: false,
    lessons: 1,
    name: skillId ?? "",
    reduced: false,
    round: 0,
    skillId: skillId ?? "",
    weight: null,
  }));

  return { graph: { skills }, kind: "exam", skills };
}

function runs(items: ChapterLesson[]) {
  const groups: ChapterLesson[][] = [];

  for (const item of items) {
    const last = groups.at(-1);

    if (last?.[0] && chapterKey(last[0]) === chapterKey(item)) {
      last.push(item);
    } else {
      groups.push([item]);
    }
  }

  return groups;
}

describe(orderStageChapters, () => {
  it.each(["learn", "exam", "language"] as const)(
    "keeps the %s path intact and in prerequisite order",
    async (kind) => {
      await fc.assert(
        fc.property(
          fc.array(fc.constantFrom("A", "B", "C", null), { maxLength: 40, minLength: 1 }),
          (ids) => {
            const items = ids.map((id, index) => lesson(String(index), id, id ?? "topic"));

            const prerequisites = new Map([
              ["C", ["A"]],
              ["topic", ["A", "B"]],
            ]);

            const order = kind === "exam" ? exam(items) : { kind };
            const ordered = orderStageChapters({ items, order, prerequisites });
            const cut = cutPathStages({ items, order, prerequisites, saved: [] });
            const path = cut.blocks.flatMap((block) => block.items);
            const chapters = runs(path);

            expect(path.map((item) => item.key).toSorted()).toStrictEqual(
              items.map((item) => item.key).toSorted(),
            );

            const expected = Map.groupBy(items, chapterKey);

            expect(chapters).toHaveLength(expected.size);

            for (const chapter of chapters) {
              const first = chapter[0];

              expect(first && expected.get(chapterKey(first))).toStrictEqual(chapter);
            }

            expect(chapters.flat()).toStrictEqual(ordered);

            const listedBackwards = new Map(
              [...prerequisites].map(([id, needs]) => [id, needs.toReversed()]),
            );

            expect(
              orderStageChapters({ items, order, prerequisites: listedBackwards }),
            ).toStrictEqual(ordered);

            const skills = ordered.map((item) => item.skillId);

            for (const [skill, needs] of [...prerequisites].filter(([id]) => skills.includes(id))) {
              for (const before of needs) {
                expect(skills.lastIndexOf(before)).toBeLessThan(skills.indexOf(skill));
              }
            }
          },
        ),
      );
    },
  );

  it("waits for the continuation's prerequisite instead of splitting at an unrelated lesson", () => {
    const items = [lesson("a1", "A"), lesson("x", "X"), lesson("b", "B"), lesson("a2", "A")];
    const prerequisites = new Map([["a2", ["b"]]]);
    const order = { kind: "learn" } as const;

    expect(
      orderStageChapters({ items, order, prerequisites }).map((item) => item.key),
    ).toStrictEqual(["x", "b", "a1", "a2"]);

    prerequisites.set("b", ["a1"]);

    expect(
      orderStageChapters({ items, order, prerequisites }).map((item) => item.key),
    ).toStrictEqual(["x", "a1", "b", "a2"]);
  });

  it("opens a topic with the chapter that introduces it and builds on it, written out or not", () => {
    const items = [
      lesson("what-it-is", "intro", "topic"),
      lesson("build-on-it", "intro", "next"),
      lesson("apply-it", "practice", "topic"),
      { ...lesson("topic#0", null, "topic"), lessons: 39 },
    ];

    const ordered = orderStageChapters({
      items,
      order: { kind: "language" },
      prerequisites: new Map([["next", ["topic"]]]),
    });

    expect(ordered.map(({ key }) => key)).toStrictEqual([
      "what-it-is",
      "build-on-it",
      "apply-it",
      "topic#0",
    ]);
  });

  it("rotates whole language units starting with the spoken opener", () => {
    const items = [
      lesson("talk", "A", "travel"),
      lesson("eat", "B", "food"),
      lesson("order", "D", "food"),
      lesson("read", "C", "travel"),
      lesson("listen", "A", "travel"),
    ];

    const ordered = orderStageChapters({
      items,
      order: { kind: "language" },
      prerequisites: new Map(),
    });

    expect(ordered.map((item) => item.key)).toStrictEqual([
      "talk",
      "listen",
      "eat",
      "read",
      "order",
    ]);
  });

  it("does not promote a later return to the unit in hand", () => {
    const items = ["a", "b", "c", "d", "e", "a"].map((id, index) => lesson(String(index), id));

    const prerequisites = new Map([
      ["1", ["0"]],
      ["2", ["1"]],
      ["3", ["2"]],
      ["4", ["2"]],
      ["5", ["3"]],
    ]);

    const input = { items, order: { kind: "language" } as const, prerequisites };
    const path = cutPathStages({ ...input, saved: [] });

    const saved = path.blocks.flatMap(({ items: rows, stage }) =>
      rows.map((item) => ({ ...item, stage, started: item.key === "0" })),
    );

    expect(path.blocks.flatMap((block) => block.items)).toStrictEqual(items);
    expect(cutPathStages({ ...input, saved })).toStrictEqual(path);
  });

  it("charges a long exam chapter enough for the other area to take several turns", () => {
    const items = [
      ...Array.from({ length: 9 }, (_, i) => lesson(String(i), "A", "algebra")),
      lesson("geometry", "C"),
      ...["B", "D", "E", "F"].map((key) => ({ ...lesson(key, key), lessons: 3 })),
    ];

    const input = { items, order: exam(items), prerequisites: new Map<string, string[]>() };
    const ordered = cutPathStages({ ...input, saved: [] });

    const saved = ordered.blocks.flatMap(({ items: lessons, stage }) =>
      lessons.map((item) => ({ ...item, stage, started: item.key === "0" })),
    );

    expect(cutPathStages({ ...input, saved })).toStrictEqual(ordered);

    expect(
      runs(ordered.blocks.flatMap((block) => block.items)).map((run) => run[0]?.chapterId),
    ).toStrictEqual(["A", "B", "D", "E", "C", "F"]);
  });
});
