import { describe, expect, it } from "vitest";
import { getDayEndWait } from "./day-end-wait";

const MINUTE = 60_000;
const DAY_ENDS_AT = Date.parse("2026-12-02T00:00:00.000Z");

describe(getDayEndWait, () => {
  it("reads again when the day ends, for a page read just now", () => {
    const now = DAY_ENDS_AT - 10 * MINUTE;
    expect(getDayEndWait({ dayEndsAt: DAY_ENDS_AT, now, readAt: now })).toBe(10 * MINUTE);
  });

  it("counts the time since a prefetched page was read, so opening it later still reads at the day's end", () => {
    expect(
      getDayEndWait({
        dayEndsAt: DAY_ENDS_AT,
        now: DAY_ENDS_AT - MINUTE,
        readAt: DAY_ENDS_AT - 4 * MINUTE,
      }),
    ).toBe(MINUTE);
  });

  it("never waits past the server's day end for a browser clock that runs slow", () => {
    const readAt = DAY_ENDS_AT - 10 * MINUTE;

    expect(getDayEndWait({ dayEndsAt: DAY_ENDS_AT, now: readAt - 5 * MINUTE, readAt })).toBe(
      10 * MINUTE,
    );
  });

  it("goes by the server's read once a fast browser clock passed the day's end, so it reads on time and not in a loop", () => {
    const readAt = DAY_ENDS_AT - 2 * MINUTE;

    expect(getDayEndWait({ dayEndsAt: DAY_ENDS_AT, now: DAY_ENDS_AT + MINUTE, readAt })).toBe(
      2 * MINUTE,
    );
  });

  it("schedules nothing for a day the server read after it ended", () => {
    expect(
      getDayEndWait({ dayEndsAt: DAY_ENDS_AT, now: DAY_ENDS_AT + MINUTE, readAt: DAY_ENDS_AT }),
    ).toBeNull();
  });
});
