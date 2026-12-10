import { describe, expect, it } from "vitest";
import { getActivityDay, getBlockFinishDay } from "./activity-day";

const goal = { timezone: "America/Sao_Paulo" };
const beforeMidnight = new Date("2026-12-10T02:59:59Z");
const afterMidnight = new Date("2026-12-10T03:00:00Z");
const ninth = new Date("2026-12-09T00:00:00Z");
const tenth = new Date("2026-12-10T00:00:00Z");

describe(getActivityDay, () => {
  it("changes day at midnight in the goal's zone, whatever the device's", () => {
    const timeZone = "Asia/Tokyo";

    expect(getActivityDay({ finishedAt: beforeMidnight, goal, timeZone })).toStrictEqual(ninth);
    expect(getActivityDay({ finishedAt: afterMidnight, goal, timeZone })).toStrictEqual(tenth);
  });

  it("uses the learner's zone for an activity with no goal", () => {
    expect(
      getActivityDay({ finishedAt: beforeMidnight, goal: null, timeZone: "Asia/Tokyo" }),
    ).toStrictEqual(tenth);
  });
});

describe(getBlockFinishDay, () => {
  it("keeps the saved day after the goal moves to another zone", () => {
    expect(
      getBlockFinishDay({
        block: { completedAt: beforeMidnight, finishedOn: ninth, status: "completed" },
        goal: { timezone: "Asia/Tokyo" },
      }),
    ).toStrictEqual(ninth);
  });

  it("works the day out for a block finished before it was saved", () => {
    expect(
      getBlockFinishDay({
        block: { completedAt: afterMidnight, finishedOn: null, status: "completed" },
        goal,
      }),
    ).toStrictEqual(tenth);
  });

  it("has no day for a block that was skipped", () => {
    expect(
      getBlockFinishDay({
        block: { completedAt: afterMidnight, finishedOn: null, status: "skipped" },
        goal,
      }),
    ).toBeNull();
  });
});
