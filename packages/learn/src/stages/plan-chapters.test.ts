import { describe, expect, it } from "vitest";
import { listPlanChapters } from "./plan-chapters";

type Stage = Parameters<typeof listPlanChapters>[0][number];

function chapter(fields: Partial<Stage["chapters"][number]>): Stage["chapters"][number] {
  return {
    cells: null,
    chapterId: null,
    closers: [],
    far: false,
    key: "row",
    lessonsDone: 0,
    lessonsTotal: 4,
    skillId: null,
    skills: [],
    state: "upcoming",
    subject: null,
    title: "Reading light",
    unitCall: null,
    writing: false,
    ...fields,
  };
}

function stage(number: number, chapters: Stage["chapters"]): Stage {
  return { chapters, end: null, lessonsDone: 0, lessonsTotal: 4, number, state: "upcoming" };
}

describe(listPlanChapters, () => {
  it("lists a chapter split over stages once, with all its lessons", () => {
    const light = "0b6f2c1e-6a4e-4d5b-9c57-2f0a4c1f7a01";
    const color = "0b6f2c1e-6a4e-4d5b-9c57-2f0a4c1f7a02";

    const chapters = listPlanChapters([
      stage(1, [chapter({ chapterId: light, key: "a", lessonsDone: 4, state: "done" })]),
      stage(2, [
        chapter({ chapterId: light, key: "b", lessonsDone: 1, lessonsTotal: 3, state: "current" }),
        chapter({ chapterId: color, key: "c", title: "Color" }),
      ]),
    ]);

    expect(chapters).toMatchObject([
      { chapterId: light, lessonsDone: 5, lessonsTotal: 7, state: "current" },
      { chapterId: color, lessonsDone: 0, lessonsTotal: 4, state: "upcoming" },
    ]);
  });
});
