import { describe, expect, it } from "vitest";
import { getExtraTime } from "./extra-time";

const done = { status: "completed" as const };

describe(getExtraTime, () => {
  it("offers more time once the day's blocks are done or stopped", () => {
    expect(
      getExtraTime({ blocks: [done, { ...done, status: "skipped" }], current: true }),
    ).toStrictEqual({ available: true, lessons: [], maps: null, minutes: 10, reason: null });
  });

  it("waits until the session is finished", () => {
    expect(
      getExtraTime({ blocks: [done, { ...done, status: "active" }], current: true }),
    ).toStrictEqual({
      available: false,
      lessons: [],
      maps: null,
      minutes: 10,
      reason: "sessionNotFinished",
    });
  });

  it("offers lessons while a scheduled mock is waiting, and waits for an added lesson to finish", () => {
    const mock = {
      kind: "checkpoint" as const,
      payload: {
        checkpoint: {
          kind: "weekly",
          mock: true,
          passMark: 0,
          phase: null,
          timeLimitMinutes: null,
        },
      },
      status: "pending" as const,
    };

    expect(getExtraTime({ blocks: [done, mock], current: true }).available).toBe(true);

    expect(getExtraTime({ blocks: [mock, { status: "pending" }], current: true }).available).toBe(
      false,
    );

    const fallback = {
      kind: "practice" as const,
      payload: { mockPreparationReview: true },
      status: "pending" as const,
    };

    expect(getExtraTime({ blocks: [mock, fallback], current: true }).available).toBe(true);
    expect(getExtraTime({ blocks: [mock], current: false }).available).toBe(false);
  });

  it("lets practice the learner asks for start before the session is done", () => {
    expect(
      getExtraTime({
        anytime: true,
        blocks: [done, { ...done, status: "pending" }],
        current: true,
      }),
    ).toStrictEqual({ available: true, lessons: [], maps: null, minutes: 10, reason: null });
  });
});
