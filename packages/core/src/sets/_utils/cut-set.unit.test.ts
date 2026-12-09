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

  it("starts at the first lesson left to study and stays in its chapter", () => {
    const items = [
      lesson({ at: 1, status: "done" }),
      lesson({ at: 2, status: "testedOut" }),
      ...chapter(2, {}, 3),
      ...chapter(3, { chapterId: "chapter-b" }, 5),
    ];

    expect(cutKeys(items)).toStrictEqual(["lesson:3", "lesson:4"]);
  });

  it("groups lessons with no chapter by their topic", () => {
    const items = [
      ...chapter(2, { chapterId: null, skillId: "topic-a" }),
      ...chapter(3, { chapterId: null, skillId: "topic-b" }, 3),
    ];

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

    expect(cutKeys(items, new Map([["skill-3", ["skill-2"]]]))).toStrictEqual(["lesson:1"]);

    expect(cutKeys(items, new Map([["skill-3", ["skill-1"]]]))).toStrictEqual([
      "lesson:1",
      "lesson:3",
      "lesson:4",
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

  it("cuts nothing while the next lesson isn't outlined, or when no lesson is left", () => {
    const boss: PathItem = { ...lesson({ at: 9 }), kind: "boss", lessonId: null };

    expect(cutKeys([lesson({ at: 1, kind: "chapter", lessonId: null }), lesson({ at: 2 })])).toBe(
      "notOutlined",
    );

    expect(cutKeys([lesson({ at: 1, status: "done" }), boss])).toBe("noLessons");
  });
});
