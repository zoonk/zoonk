import { describe, expect, it } from "vitest";
import { type DayEntry, findDayTap } from "./day-entry";

const NOW = Date.parse("2026-10-15T12:00:00.000Z");
const LOCAL_DATE = new Date("2026-10-15T00:00:00.000Z");
const HREF = "/session?goal=goal-x";

function entry(overrides: Partial<DayEntry> = {}): DayEntry {
  return {
    applied: false,
    day: {
      sessionId: null,
      shown: {
        day: {
          blocks: [
            { position: 0, status: "pending" },
            { position: 1, status: "pending" },
          ] as unknown as DayEntry["day"]["shown"]["day"]["blocks"],
          dayEndsAt: Date.parse("2026-10-16T00:00:00.000Z"),
          lessonsComing: false,
          localDate: LOCAL_DATE,
          minutes: { dailyGoal: 20, done: 0, left: 20, planned: 20 },
          nextPosition: 0,
          sessionBar: { completed: 0, total: 2 },
        },
        goalId: "goal-x",
        userId: "learner",
      },
    },
    expired: false,
    focusMain: true,
    here: async () => true,
    href: HREF,
    id: 1,
    next: true,
    result: null,
    shown: false,
    step: {
      blockId: null,
      position: 0,
      ref: { position: 0 } as DayEntry["step"]["ref"],
      screen: "session",
    },
    tappedAt: NOW - 500,
    waiting: false,
    ...overrides,
  };
}

const scope = { href: HREF, learner: "learner" };

describe(findDayTap, () => {
  const blocks = [
    { position: 0, status: "pending" },
    { position: 1, status: "pending" },
    { position: 2, status: "pending" },
  ];

  const day = { blocks, goalId: "goal-x", localDate: LOCAL_DATE };

  it("draws the tapped step busy from the tap, with the focus its control had", () => {
    expect(findDayTap({ ...scope, day, entry: entry() })).toStrictEqual({
      step: blocks[0],
      tap: { focus: true, state: "opening", tappedAt: NOW - 500 },
    });
  });

  it("says a failed tap failed, so the step offers Start again", () => {
    const failed = entry({ result: { kind: "failed" } });

    expect(findDayTap({ ...scope, day, entry: failed })?.tap.state).toBe("failed");
  });

  it("draws nothing with no tap, for another identity, once signed out, or on another page", () => {
    expect(findDayTap({ ...scope, day, entry: null })).toBeNull();
    expect(findDayTap({ ...scope, day, entry: entry(), learner: null })).toBeNull();
    expect(findDayTap({ ...scope, day, entry: entry(), learner: "someone-else" })).toBeNull();

    expect(findDayTap({ ...scope, day, entry: entry(), href: "/session?goal=goal-y" })).toBeNull();
  });

  it("never applies to another goal's day, another day, or a step the day doesn't hold", () => {
    expect(findDayTap({ ...scope, day: { ...day, goalId: "goal-y" }, entry: entry() })).toBeNull();

    expect(
      findDayTap({
        ...scope,
        day: { ...day, localDate: new Date("2026-10-16T00:00:00.000Z") },
        entry: entry(),
      }),
    ).toBeNull();

    const elsewhere = entry({ step: { ...entry().step, position: 5 } });

    expect(findDayTap({ ...scope, day, entry: elsewhere })).toBeNull();
  });
});
