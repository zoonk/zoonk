import { describe, expect, it } from "vitest";
import fixtures from "../../../../fixtures/writing-guides.json";
import { type SavedWritingResult, savedWritingResultSchema } from "../writing-contract";
import { compareWritingProgress } from "./writing-progress";

const previous = savedWritingResultSchema.parse(fixtures.rewriteProgress.saved);

function regrade(change: (grade: SavedWritingResult & { kind: "points" }) => void) {
  const grade = structuredClone(previous);

  if (grade.kind !== "points") {
    throw new Error("Expected a points grade");
  }

  change(grade);
  return grade;
}

describe(compareWritingProgress, () => {
  it("marks nothing better when the step's criterion got the same award again", () => {
    expect(compareWritingProgress({ current: previous, previous })).toStrictEqual({
      fixed: [],
      persists: ["c2"],
    });
  });

  it("marks a criterion better when its level rose or its points passed the last version's", () => {
    const raised = regrade((grade) => {
      grade.criteria[1] = { ...grade.criteria[1]!, level: "complete" };
      grade.rows[1] = { ...grade.rows[1]!, earned: 200 };
    });

    expect(compareWritingProgress({ current: raised, previous })).toStrictEqual({
      fixed: ["c2"],
      persists: [],
    });
  });

  it("claims no gain from ranges that still overlap", () => {
    const before = regrade((grade) => {
      grade.rows[1] = { ...grade.rows[1]!, earned: 120, range: { high: 160, low: 120 } };
    });

    const after = regrade((grade) => {
      grade.rows[1] = { ...grade.rows[1]!, earned: 140, range: { high: 180, low: 140 } };
    });

    expect(compareWritingProgress({ current: after, previous: before })).toStrictEqual({
      fixed: [],
      persists: ["c2"],
    });
  });

  it("has nothing to compare on a first draft", () => {
    expect(compareWritingProgress({ current: previous, previous: null })).toBeNull();
  });
});
