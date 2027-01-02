import { type FoundStop, type PathRow } from "@zoonk/core/schools/paths/path-contract";
import { describe, expect, it } from "vitest";
import { changePath, listStopIds, readPathChanges, showPaths } from "./path-changes";

const stop = (given: Pick<FoundStop, "kind" | "skillId"> & Partial<FoundStop>): FoundStop => ({
  itemId: null,
  itemIds: [],
  key: `${given.kind}:${given.skillId}`,
  lessonId: null,
  minutes: null,
  picture: null,
  state: "ready",
  title: given.skillId,
  ...given,
});

const student = (name: string) => ({
  enrollmentId: name,
  name: { full: name, initials: name, kept: name, short: name },
  personId: name,
});

const PRACTICE = stop({ kind: "practice", skillId: "halves" });

const UNWRITTEN = stop({ key: "topic:7", kind: "lesson", skillId: "halves", state: "missing" });

const WRITTEN = stop({ key: "lesson:9", kind: "lesson", lessonId: "9", skillId: "halves" });

const propose = (lesson: FoundStop, names: string[]): PathRow => ({
  age: 12,
  classSubjectId: "math",
  goal: { id: "halves", name: "Halves", picture: null },
  goals: [],
  gradeKey: "7",
  more: [],
  stops: [lesson, PRACTICE],
  students: names.map((name) => student(name)),
});

describe(showPaths, () => {
  it("gives nobody back what a teacher took away once a lesson is written and the paths are proposed again", () => {
    const before = propose(UNWRITTEN, ["ana", "bo", "cai"]);
    const [ana, bo] = before.students;

    const leftOut = changePath({
      change: { isLeftOut: true },
      changes: readPathChanges("new"),
      row: before,
      students: ana ? [ana] : [],
    });

    const changes = changePath({
      change: { stopIds: listStopIds([PRACTICE]) },
      changes: leftOut,
      row: before,
      students: bo ? [bo] : [],
    });

    const shown = showPaths({ changes, proposed: [propose(WRITTEN, ["cai", "bo", "ana"])] });

    expect(
      shown.map(({ isLeftOut, stops, students }) => ({
        isLeftOut,
        stops: stops.map(({ key }) => key),
        who: students.map(({ personId }) => personId),
      })),
    ).toStrictEqual([
      { isLeftOut: false, stops: ["lesson:9", "practice:halves"], who: ["cai"] },
      { isLeftOut: false, stops: ["practice:halves"], who: ["bo"] },
      { isLeftOut: true, stops: ["lesson:9", "practice:halves"], who: ["ana"] },
    ]);
  });
});
