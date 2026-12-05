import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type DayEntry } from "./day-entry";
import { beginDayEntry, endDayEntry, getDayEntry, updateDayEntry } from "./day-entry-registry";

const NOW = Date.parse("2026-10-16T00:30:00.000Z");
const DAY_ENDED_AT = Date.parse("2026-10-16T00:00:00.000Z");

function tapAfterDayEnd({ waiting }: { waiting: boolean }) {
  return beginDayEntry({
    day: {
      sessionId: "session-x",
      shown: {
        day: {
          blocks: [] as unknown as DayEntry["day"]["shown"]["day"]["blocks"],
          dayEndsAt: DAY_ENDED_AT,
          lessonsComing: false,
          localDate: new Date("2026-10-15T00:00:00.000Z"),
          minutes: { dailyGoal: 20, done: 0, left: 20, planned: 20 },
          nextPosition: 0,
          sessionBar: { completed: 0, total: 1 },
        },
        goalId: "goal-x",
        userId: "learner",
      },
    },
    focusMain: false,
    here: async () => true,
    href: "/session?block=block-x",
    next: false,
    step: { blockId: "block-x", position: 0, ref: null, screen: "session" },
    tappedAt: NOW,
    waiting,
  });
}

describe("day entries", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
  });

  afterEach(() => {
    endDayEntry();
    vi.useRealTimers();
  });

  it("holds a tap made after its day ended until the server answers, which decides what it opens", () => {
    const entry = tapAfterDayEnd({ waiting: false });

    expect(getDayEntry()?.expired).toBe(false);

    updateDayEntry(entry.id, { result: { kind: "refresh" } });

    expect(getDayEntry()).toMatchObject({ expired: false, result: { kind: "refresh" } });
  });

  it("lets an answer nothing applied go a minute after it came", () => {
    const entry = tapAfterDayEnd({ waiting: false });
    updateDayEntry(entry.id, { result: { kind: "failed" } });

    vi.advanceTimersByTime(60_000);

    expect(getDayEntry()?.expired).toBe(true);
  });

  it("never draws an intro waiting for Start after the day it showed has ended", () => {
    tapAfterDayEnd({ waiting: true });

    expect(getDayEntry()?.expired).toBe(true);
  });
});
