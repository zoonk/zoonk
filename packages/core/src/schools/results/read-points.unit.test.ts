import { describe, expect, it } from "vitest";
import { findPlace } from "../places/find-place";
import { findStages } from "../writing/early-writing";
import { type PointRow, toWritingPoints } from "./read-points";

const row = (schoolId: string, levels: number[], month = "2026-10-01"): PointRow => ({
  aboutKey: "children.order",
  gradeKey: "4",
  levels,
  month: new Date(month),
  schoolId,
  students: levels.reduce((sum, one) => sum + one, 0),
  subjectKey: "portuguese",
  up: 1,
});

describe(toWritingPoints, () => {
  const rows = [
    row("large", [0, 10, 10, 0]),
    // The same children a month later, and fewer of them.
    row("large", [0, 0, 4, 2], "2026-11-01"),
    row("next", [0, 6, 0, 0]),
    row("small", [3, 0, 0, 0]),
  ];

  it("never shows a handful of students, or the school that would give them away", () => {
    const [small, next, large] = ["small", "next", "large"].map((schoolId) =>
      toWritingPoints(rows, { schoolId }),
    );

    expect([small, next]).toStrictEqual([[], []]);
    expect(large).toMatchObject([{ levels: [0, 50, 50, 0] }]);
    expect(toWritingPoints([row("small", [3, 0, 0, 0])])).toStrictEqual([]);
  });

  it("counts a child of several months once in the whole town", () => {
    expect(toWritingPoints(rows)).toMatchObject([{ levels: [10, 55, 34, 0], up: 3 }]);
  });

  it("shows how a child writes at each stage, while their place has the same ones", () => {
    const place = findPlace({ code: "BR" });
    const { key = "", stages = [] } = findStages({ language: "pt", place }) ?? {};
    const early = { ...row("large", [2, 3, 5, 0]), aboutKey: key };
    const [point] = toWritingPoints([early], { places: [place] });

    expect(point?.stages).toStrictEqual(stages.map(({ name, sample }) => ({ name, sample })));

    const old = { ...early, aboutKey: `${key}.gone` };

    expect(toWritingPoints([old], { places: [place] })).toMatchObject([{ stages: null }]);
  });
});
