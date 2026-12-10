import { describe, expect, it } from "vitest";
import { type PathItem } from "../../plans/path/path-items";
import { cutSet } from "./cut-set";

type Lesson = Partial<PathItem> & { at: number };

function lesson({ at, ...attrs }: Lesson): PathItem {
  return {
    chapterId: "chapter-a",
    id: `item-${at}`,
    key: `lesson:${at}`,
    kind: "lesson",
    lessonId: `lesson-${at}`,
    lessons: null,
    phase: 0,
    skillId: `skill-${at}`,
    status: "todo",
    title: `Lesson ${at}`,
    ...attrs,
  };
}

function chapter(count: number, attrs: Partial<PathItem> = {}, from = 1): PathItem[] {
  return Array.from({ length: count }, (_, index) => lesson({ at: from + index, ...attrs }));
}

/** The path once its first `count` lessons are studied. */
function studied(items: PathItem[], count: number): PathItem[] {
  return items.map((item, index) => (index < count ? { ...item, status: "done" } : item));
}

function cutKeys(items: PathItem[], prerequisites?: Map<string, string[]>): string[] | string {
  const result = cutSet({ items, prerequisites });
  return result.status === "cut" ? result.cut.lessons.map((item) => item.key) : result.status;
}

describe(cutSet, () => {
  it.each([
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 4],
    [5, 3],
    [6, 3],
    [7, 3],
  ])("takes from a chapter with %i lessons left its next %i", (left, taken) => {
    expect(cutKeys(chapter(left))).toHaveLength(taken);
  });

  it("starts at the first lesson left to study and fills up from the next chapter", () => {
    const items = [
      lesson({ at: 1, status: "done" }),
      lesson({ at: 2, status: "testedOut" }),
      ...chapter(2, {}, 3),
      ...chapter(3, { chapterId: "chapter-b" }, 5),
    ];

    expect(cutKeys(items)).toStrictEqual(["lesson:3", "lesson:4", "lesson:5"]);
  });

  it("gives topics of one lesson each sets of three", () => {
    const items = Array.from({ length: 7 }, (_, index) =>
      lesson({ at: index + 1, chapterId: null, skillId: `topic-${index + 1}` }),
    );

    expect(cutKeys(items)).toStrictEqual(["lesson:1", "lesson:2", "lesson:3"]);

    expect(cutKeys(studied(items, 3))).toStrictEqual([
      "lesson:4",
      "lesson:5",
      "lesson:6",
      "lesson:7",
    ]);
  });

  it("cuts a chapter of five into three, then its last two filled to three from the next chapter", () => {
    const items = [...chapter(5), ...chapter(3, { chapterId: "chapter-b" }, 6)];

    expect(cutKeys(items)).toStrictEqual(["lesson:1", "lesson:2", "lesson:3"]);
    expect(cutKeys(studied(items, 3))).toStrictEqual(["lesson:4", "lesson:5", "lesson:6"]);
    expect(cutKeys(studied(items, 6))).toStrictEqual(["lesson:7", "lesson:8"]);
  });

  it("takes a fourth lesson that would be left over alone in a chapter it's already in", () => {
    const items = [
      ...chapter(2),
      ...chapter(2, { chapterId: "chapter-b" }, 3),
      ...chapter(3, { chapterId: "chapter-c" }, 5),
    ];

    expect(cutKeys(items)).toStrictEqual(["lesson:1", "lesson:2", "lesson:3", "lesson:4"]);
  });

  it("makes a phase's last two lessons its last set", () => {
    const items = [
      ...chapter(3),
      ...chapter(2, { chapterId: "chapter-b" }, 4),
      ...chapter(3, { chapterId: "chapter-c", phase: 1 }, 6),
    ];

    expect(cutKeys(studied(items, 3))).toStrictEqual(["lesson:4", "lesson:5"]);
  });

  it("fills lessons with no chapter from the next topic", () => {
    const items = [
      ...chapter(2, { chapterId: null, skillId: "topic-a" }),
      ...chapter(3, { chapterId: null, skillId: "topic-b" }, 3),
    ];

    expect(cutKeys(items)).toStrictEqual(["lesson:1", "lesson:2", "lesson:3"]);
  });

  it("takes nothing after the last lessons of a unit that ends with its call", () => {
    const call: PathItem = { ...lesson({ at: 90 }), kind: "checkpoint", lessonId: null };

    const items = [...chapter(2), call, ...chapter(3, { chapterId: "chapter-b" }, 3)];

    expect(cutKeys(items)).toStrictEqual(["lesson:1", "lesson:2"]);
  });

  it("passes over another chapter's lessons that sit between its own", () => {
    const items = [
      lesson({ at: 1 }),
      lesson({ at: 2, chapterId: "chapter-b" }),
      lesson({ at: 3 }),
      lesson({ at: 4, chapterId: "chapter-b" }),
      lesson({ at: 5 }),
    ];

    expect(cutKeys(items)).toStrictEqual(["lesson:1", "lesson:3", "lesson:5"]);
  });

  it("never pulls a lesson ahead of one it builds on", () => {
    const items = [
      lesson({ at: 1 }),
      lesson({ at: 2, chapterId: "chapter-b" }),
      lesson({ at: 3 }),
      lesson({ at: 4 }),
    ];

    // The lesson it builds on comes first, as the path has it.
    expect(cutKeys(items, new Map([["skill-3", ["skill-2"]]]))).toStrictEqual([
      "lesson:1",
      "lesson:2",
      "lesson:3",
      "lesson:4",
    ]);

    // Nothing holds its chapter's lessons back, and the phase's one other lesson isn't left alone.
    expect(cutKeys(items, new Map([["skill-3", ["skill-1"]]]))).toStrictEqual([
      "lesson:1",
      "lesson:3",
      "lesson:4",
      "lesson:2",
    ]);

    const learned = items.map((item) =>
      item.key === "lesson:2" ? { ...item, status: "done" as const } : item,
    );

    expect(cutKeys(learned, new Map([["skill-3", ["skill-2"]]]))).toHaveLength(3);
  });

  it("never leaves its phase", () => {
    const items = [...chapter(2), ...chapter(2, { phase: 1 }, 3)];

    expect(cutKeys(items)).toStrictEqual(["lesson:1", "lesson:2"]);
  });

  it("ends before a lesson of its chapter that isn't outlined", () => {
    const items = [lesson({ at: 1 }), lesson({ at: 2, lessonId: null }), lesson({ at: 3 })];

    expect(cutKeys(items)).toStrictEqual(["lesson:1"]);
  });

  it("cuts, as if outlined, the set lessons with nothing to open yet will make", () => {
    const items = [
      lesson({ at: 1 }),
      ...Array.from({ length: 4 }, (_, index) =>
        lesson({ at: index + 2, chapterId: null, lessonId: null, skillId: `topic-${index + 2}` }),
      ),
    ];

    const result = cutSet({ asIfOutlined: true, items: studied(items, 1) });

    expect(result.status === "cut" && result.cut.lessons.map((item) => item.key)).toStrictEqual([
      "lesson:2",
      "lesson:3",
      "lesson:4",
      "lesson:5",
    ]);
  });

  it("counts a topic not outlined yet as the lessons it holds, as if outlined", () => {
    const topic = (at: number, lessons: number) =>
      lesson({ at, chapterId: null, lessonId: null, lessons, skillId: `skill-${at - 1}` });

    const items = [
      lesson({ at: 1, status: "done" }),
      topic(2, 19),
      lesson({ at: 3 }),
      topic(4, 14),
      lesson({ at: 5 }),
    ];

    const result = cutSet({ asIfOutlined: true, items });

    expect(result.status === "cut" && result.cut.lessons.map((item) => item.key)).toStrictEqual([
      "lesson:2",
      "lesson:2#1",
      "lesson:2#2",
    ]);
  });

  it("cuts nothing while the next lesson isn't outlined, or when no lesson is left", () => {
    const boss: PathItem = { ...lesson({ at: 9 }), kind: "boss", lessonId: null };

    expect(cutKeys([lesson({ at: 1, kind: "chapter", lessonId: null }), lesson({ at: 2 })])).toBe(
      "notOutlined",
    );

    expect(cutKeys([lesson({ at: 1, status: "done" }), boss])).toBe("noLessons");
  });
});
