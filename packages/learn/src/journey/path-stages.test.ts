import { describe, expect, it } from "vitest";
import { type PathStageRow, listPathStageRows, withoutFarChapters } from "./path-stages";

type Stage = { number: number; state: "current" | "done" | "upcoming" };

const STATES = { cur: "current", done: "done", next: "upcoming" } as const;

function stages(states: string): Stage[] {
  return states
    .split(" ")
    .map((state, index) => ({ number: index + 1, state: STATES[state as keyof typeof STATES] }));
}

function describeRows(rows: readonly PathStageRow<Stage>[]): string[] {
  return rows.map((row) => {
    if (row.kind === "stage") {
      return String(row.stage.number);
    }

    const numbers = row.stages.map((stage) => stage.number);
    return `${row.kind} ${numbers[0]}–${numbers.at(-1)}`;
  });
}

describe(listPathStageRows, () => {
  it("folds the finished stages into one row and the far ones behind their count", () => {
    expect(
      describeRows(listPathStageRows(stages("done done done cur next next next next next next"))),
    ).toStrictEqual(["finished 1–3", "4", "5", "6", "far 7–10"]);
  });

  it("lists every stage when folding the rest would hide fewer than three", () => {
    expect(
      describeRows(listPathStageRows(stages("done done done cur next next next next"))),
    ).toStrictEqual(["finished 1–3", "4", "5", "6", "7", "8"]);
  });

  it("folds stages a test finished ahead of the learner where they sit, and counts only open ones as near", () => {
    expect(
      describeRows(
        listPathStageRows(stages("done cur done done done next done done next next next next")),
      ),
    ).toStrictEqual(["finished 1–1", "2", "finished 3–5", "6", "finished 7–8", "9", "far 10–12"]);
  });

  it("folds a finished plan into one row", () => {
    expect(describeRows(listPathStageRows(stages("done done done done")))).toStrictEqual([
      "finished 1–4",
    ]);
  });
});

describe(withoutFarChapters, () => {
  it("keeps the chapters of every stage the path draws near the learner, and only theirs", () => {
    const listed = stages("done cur next next next next next").map((stage) => ({
      ...stage,
      chapters: ["chapter"],
    }));

    expect(withoutFarChapters(listed).map((stage) => stage.chapters.length)).toStrictEqual([
      1, 1, 1, 1, 0, 0, 0,
    ]);
  });
});
