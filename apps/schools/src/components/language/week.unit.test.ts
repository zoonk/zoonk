import { describe, expect, it } from "vitest";
import { type WeekStudent, classProgress, weekRows } from "./week";

function student(personId: string, minutes: number, target: number): WeekStudent {
  return {
    days: [],
    enrollmentId: personId,
    minutes,
    name: { full: "Ana Ruiz", initials: "AR", kept: "Ana", short: "Ana" },
    personId,
    target,
  };
}

describe("a class's weekly download", () => {
  it("keeps namesakes separate, leaves an earlier week blank and counts only those asked", () => {
    const last = { from: "2026-03-02", minutes: 20, students: [student("first", 14, 20)] };

    const current = {
      from: "2026-03-09",
      minutes: 30,
      students: [student("first", 31, 30), student("second", 7, 0)],
    };

    expect(classProgress(current)).toStrictEqual({ count: 1, done: 1 });

    expect(weekRows([current, last], "Student", (week) => week.from)).toStrictEqual([
      ["Student", "2026-03-02", "2026-03-09"],
      ["Ana Ruiz", "14", "31"],
      ["Ana Ruiz", "", "7"],
    ]);
  });
});
