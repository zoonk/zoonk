import { describe, expect, it } from "vitest";
import { type PathStageRow, listPathStageRows } from "./path-stages";

type Stage = {
  lessonsKnown?: number;
  lessonsTotal: number;
  number: number;
  state: "current" | "done" | "upcoming";
};

const STATES = { cur: "current", done: "done", known: "done", next: "upcoming" } as const;

function stages(states: string): Stage[] {
  return states
    .split(" ")
    .map((state, index) => ({
      lessonsTotal: 10,
      number: index + 1,
      state: STATES[state as keyof typeof STATES],
      ...(state === "known" && { lessonsKnown: 10 }),
    }));
}

function describeRows(rows: readonly PathStageRow<Stage>[]): string[] {
  return rows.map((row) => {
    if (row.kind === "stage") {
      return String(row.stage.number);
    }

    const numbers = row.stages.map((stage) => stage.number);
    const kind = row.kind === "finished" ? row.over : row.kind;
    return `${kind} ${numbers[0]}–${numbers.at(-1)}`;
  });
}

describe(listPathStageRows, () => {
  it("folds the finished stages into one row and the far ones behind their count", () => {
    expect(
      describeRows(listPathStageRows(stages("done done done cur next next next next next next"))),
    ).toStrictEqual(["done 1–3", "4", "5", "6", "far 7–10"]);
  });

  it("lists every stage when folding the rest would hide fewer than three", () => {
    expect(
      describeRows(listPathStageRows(stages("done done done cur next next next next"))),
    ).toStrictEqual(["done 1–3", "4", "5", "6", "7", "8"]);
  });

  it("folds stages a test finished ahead of the learner where they sit, and counts only open ones as near", () => {
    expect(
      describeRows(
        listPathStageRows(stages("done cur done done done next done done next next next next")),
      ),
    ).toStrictEqual(["1", "2", "done 3–5", "6", "done 7–8", "9", "far 10–12"]);
  });

  it("folds a finished plan into one row", () => {
    expect(describeRows(listPathStageRows(stages("done done done done")))).toStrictEqual([
      "done 1–4",
    ]);
  });

  it("folds stages a test found known apart from the ones the learner studied", () => {
    expect(
      describeRows(listPathStageRows(stages("done known cur known known known next next"))),
    ).toStrictEqual(["1", "2", "3", "known 4–6", "7", "8"]);
  });
});
