import { describe, expect, it } from "vitest";
import { groupCompletedLessons } from "./completed-lesson-groups";

const names = new Map([
  ["math-1", "Mathematics"],
  ["math-2", "Mathematics"],
  ["history", "History"],
]);

function lessonsOf(...skills: (string | null)[]) {
  return skills.map((skillId) => ({ skillIds: skillId ? [skillId] : [] }));
}

const LONG = lessonsOf(
  "history",
  "math-1",
  "math-2",
  "math-1",
  null,
  "history",
  "math-1",
  "math-2",
  "math-1",
  "math-2",
  "history",
);

describe(groupCompletedLessons, () => {
  it("counts each group, the one with the most lessons first, and keys every lesson", () => {
    const grouped = groupCompletedLessons({
      goalKind: "exam",
      groups: { kind: "subjects", names },
      lessons: LONG,
    });

    expect(grouped.filter).toStrictEqual({
      groups: [
        { key: "mathematics", lessons: 7, name: "Mathematics" },
        { key: "history", lessons: 3, name: "History" },
      ],
      kind: "subjects",
      total: 11,
    });

    expect(grouped.keys.slice(0, 5)).toStrictEqual([
      "history",
      "mathematics",
      "mathematics",
      "mathematics",
      null,
    ]);
  });

  it("uses the group a lesson's first skill in the plan belongs to", () => {
    const lessons = [{ skillIds: ["outside-the-plan", "history", "math-1"] }, ...LONG];

    const grouped = groupCompletedLessons({
      goalKind: "exam",
      groups: { kind: "subjects", names },
      lessons,
    });

    expect(grouped.keys[0]).toBe("history");
  });
});
