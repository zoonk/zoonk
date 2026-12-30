import { type PlanItem } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { PATH_KEY } from "./path-key";
import { readStageIds } from "./saved-stage-ids";

type Row = Pick<
  PlanItem,
  "chapterId" | "facts" | "id" | "kind" | "lessons" | "skillId" | "stage" | "stageId"
>;

const OLD_KEY = "stages:0a1b2c3d";

function lessons(chapterId: string, size: number, stage: number | null): Row[] {
  return Array.from({ length: size }, (_, index) => ({
    chapterId,
    facts: null,
    id: `${chapterId}-${index}`,
    kind: "lesson",
    lessons: null,
    skillId: null,
    stage,
    stageId: null,
  }));
}

function closer(kind: "boss" | "checkpoint" | "practice", stage: number, id: string): Row {
  const facts = { firstLessonKey: "lesson:first" };
  return { chapterId: null, facts, id, kind, lessons: null, skillId: null, stage, stageId: null };
}

function read(items: Row[], input: { inputsKey?: string; lastStage?: number } = {}) {
  const rows = readStageIds({ inputsKey: OLD_KEY, items, lastStage: 0, ...input });
  return rows.map(({ stageId }) => stageId);
}

describe(readStageIds, () => {
  it("cuts the old stages into sets of a visit, the fight's set keeping the id that names it", () => {
    const items = [
      ...lessons("a", 6, 1),
      ...lessons("b", 4, 1),
      closer("boss", 1, "won"),
      ...lessons("c", 5, 2),
      closer("boss", 2, "next"),
    ];

    expect(read(items, { lastStage: 4 })).toStrictEqual([
      5, 5, 5, 6, 6, 6, 1, 1, 1, 1, 1, 7, 7, 7, 2, 2, 2,
    ]);
  });

  it("gives an old stage's id to its last set when no fight ends it", () => {
    const items = [
      ...lessons("a", 3, 1),
      closer("checkpoint", 1, "call-a"),
      ...lessons("b", 5, 1),
      closer("checkpoint", 1, "call-b"),
    ];

    expect(read(items)).toStrictEqual([2, 2, 2, 2, 3, 3, 3, 1, 1, 1]);
  });

  it("counts a topic nobody outlined by the lessons each row stands for", () => {
    const [first, second, third] = lessons("a", 3, 1).map((row) => ({
      ...row,
      chapterId: null,
      skillId: "s",
    }));

    expect(
      read([
        { ...first!, lessons: 4 },
        { ...second!, lessons: 4 },
        { ...third!, lessons: 3 },
      ]),
    ).toStrictEqual([2, 3, 1]);
  });

  it("works ids out again when the release before saved the path over them", () => {
    const stale = lessons("a", 6, 1).map((row, index) => ({ ...row, stageId: index < 5 ? 9 : 8 }));

    expect(read(stale, { lastStage: 9 })).toStrictEqual([10, 10, 10, 1, 1, 1]);

    expect(read(stale, { inputsKey: `${PATH_KEY}0a1b`, lastStage: 9 })).toStrictEqual([
      9, 9, 9, 9, 9, 8,
    ]);
  });

  it("leaves lessons in no stage without an id", () => {
    expect(read([...lessons("a", 2, null), ...lessons("b", 2, 3)])).toStrictEqual([
      null,
      null,
      3,
      3,
    ]);
  });
});
