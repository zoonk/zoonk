import { describe, expect, it } from "vitest";
import { buildChapterLessons } from "./chapter-lessons";

function lesson(id: string, skillIds: string[]) {
  return {
    contentStatus: "completed" as const,
    estimatedMinutes: 4,
    id,
    skillIds,
    summary: null,
    title: `Lesson ${id}`,
  };
}

const lessons = [
  lesson("a1", ["ferritin"]),
  lesson("a2", ["ferritin"]),
  lesson("b1", ["tsat"]),
  lesson("b2", ["tsat"]),
  lesson("c1", ["workup"]),
];

const connections = new Map([
  ["ferritin", "Ferritin tells iron deficiency apart."],
  ["tsat", "Saturation catches what ferritin hides."],
]);

function build(finished: string[]) {
  return buildChapterLessons({
    chapterId: "chapter",
    connections,
    deadline: false,
    finishedLessonIds: new Set(finished),
    items: [],
    lessons,
    sessionLessonIds: [],
    studied: new Set(),
  }).map((row) => [row.lessonId, row.goalConnection]);
}

describe(buildChapterLessons, () => {
  it("puts each skill's sentence once, on the first lesson of its run the learner hasn't finished", () => {
    expect(build([])).toStrictEqual([
      ["a1", "Ferritin tells iron deficiency apart."],
      ["a2", null],
      ["b1", "Saturation catches what ferritin hides."],
      ["b2", null],
      ["c1", null],
    ]);

    expect(build(["a1", "b1", "b2"])).toStrictEqual([
      ["a1", null],
      ["a2", "Ferritin tells iron deficiency apart."],
      ["b1", null],
      ["b2", null],
      ["c1", null],
    ]);
  });

  it("puts none on a chapter of a goal without sentences", () => {
    const rows = buildChapterLessons({
      chapterId: "chapter",
      deadline: false,
      finishedLessonIds: new Set(),
      items: [],
      lessons,
      sessionLessonIds: [],
      studied: new Set(),
    });

    expect(rows.every((row) => row.goalConnection === null)).toBe(true);
  });
});
