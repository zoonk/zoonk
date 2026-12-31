import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { describe, expect, it } from "vitest";
import { getStep, pickNow } from "./pick-now";

const DAY = "2027-01-14";
const at = (time: string) => Date.parse(`${DAY}T${time}:00Z`);

function meeting(
  className: string,
  [starts, ends]: readonly [string, string],
  { isSaid = false, isTaken = false } = {},
): TodayMeeting {
  return {
    classId: className,
    className,
    classSubjectId: `${className}-math`,
    day: DAY,
    ends,
    endsAt: `${DAY}T${ends}:00.000Z`,
    languages: ["en"],
    note: null,
    plans: [{ id: className, itemId: "item", picture: null, title: "Ratios" }],
    roll: { slot: 1, taken: isTaken ? { here: 24, of: 26 } : null },
    schoolId: "school",
    sessionSlot: 1,
    starts,
    startsAt: `${DAY}T${starts}:00.000Z`,
    state: isSaid ? "taught" : "planned",
    subjectKey: "math",
    subjectName: { en: "Math" },
  };
}

const names = (meetings: readonly TodayMeeting[]) => meetings.map(({ className }) => className);

describe(pickNow, () => {
  it("moves on to the next class ten minutes before it, and leaves the last one's question waiting", () => {
    const meetings = [
      meeting("7B", ["08:20", "09:10"], { isTaken: true }),
      meeting("8A", ["09:10", "10:00"]),
    ];

    const before = pickNow({ meetings, now: at("08:59") });
    const after = pickNow({ meetings, now: at("09:01") });

    expect([names(before.current), names(before.unsaid)]).toStrictEqual([["7B"], []]);
    expect([names(after.current), names(after.unsaid)]).toStrictEqual([["8A"], ["7B"]]);
  });

  it("stays on a class nobody took attendance for until it ends, and then still asks for it", () => {
    const meetings = [meeting("7B", ["08:20", "09:10"]), meeting("8A", ["09:10", "10:00"])];

    expect(names(pickNow({ meetings, now: at("09:05") }).current)).toStrictEqual(["7B"]);
    expect(names(pickNow({ meetings, now: at("09:15") }).untaken)).toStrictEqual(["7B"]);
  });

  it("goes on to the next class once somebody said how this one went", () => {
    const meetings = [
      meeting("7B", ["08:20", "09:10"], { isSaid: true, isTaken: true }),
      meeting("8A", ["10:20", "11:10"]),
    ];

    expect(names(pickNow({ meetings, now: at("09:02") }).current)).toStrictEqual(["8A"]);
  });
});

describe(getStep, () => {
  it("only opens the plan before a class, then takes attendance, starts it and asks if they finished", () => {
    const untaken = meeting("7B", ["08:20", "09:10"]);
    const taken = meeting("7B", ["08:20", "09:10"], { isTaken: true });

    expect([
      getStep({ meeting: untaken, now: at("08:00") }),
      getStep({ meeting: untaken, now: at("08:15") }),
      getStep({ meeting: taken, now: at("08:25") }),
      getStep({ meeting: taken, now: at("09:03") }),
    ]).toStrictEqual(["ready", "attendance", "start", "finish"]);
  });
});
