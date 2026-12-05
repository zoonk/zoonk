import { describe, expect, it } from "vitest";
import { getDayEndWait } from "./day-end-wait";

const MINUTE = 60_000;
const DAY_ENDS_AT = Date.parse("2026-12-02T00:00:00.000Z");

function wait({
  now,
  readAt,
  readAfterEnd = false,
}: {
  now: number;
  readAt: number;
  readAfterEnd?: boolean;
}) {
  return getDayEndWait({ dayEndsAt: DAY_ENDS_AT, now, readAfterEnd, readAt });
}

describe(getDayEndWait, () => {
  it("reads again when the day ends, for a page read just now", () => {
    const now = DAY_ENDS_AT - 10 * MINUTE;

    expect(wait({ now, readAt: now })).toBe(10 * MINUTE);
  });

  it("counts the time since a prefetched page was read, so opening it later still reads at the day's end", () => {
    expect(wait({ now: DAY_ENDS_AT - MINUTE, readAt: DAY_ENDS_AT - 4 * MINUTE })).toBe(MINUTE);
  });

  it("reads at once for a prefetched page opened after its day ended", () => {
    expect(wait({ now: DAY_ENDS_AT + 5 * MINUTE, readAt: DAY_ENDS_AT - 10 * MINUTE })).toBe(0);
  });

  it("reads at once when the server's read itself crossed the day's end", () => {
    expect(wait({ now: DAY_ENDS_AT + 1000, readAt: DAY_ENDS_AT + 500 })).toBe(0);
  });

  it("never waits past the server's day end for a browser clock that runs slow", () => {
    const readAt = DAY_ENDS_AT - 10 * MINUTE;

    expect(wait({ now: readAt - 5 * MINUTE, readAt })).toBe(10 * MINUTE);
  });

  it("reads once for a fast browser clock, then goes by the fresh read to the server's day end", () => {
    expect(wait({ now: DAY_ENDS_AT + MINUTE, readAt: DAY_ENDS_AT - 2 * MINUTE })).toBe(0);

    expect(
      wait({ now: DAY_ENDS_AT + MINUTE, readAfterEnd: true, readAt: DAY_ENDS_AT - 2 * MINUTE }),
    ).toBe(2 * MINUTE);
  });

  it("stops after one read for a day the server still shows after it ended", () => {
    expect(
      wait({ now: DAY_ENDS_AT + MINUTE, readAfterEnd: true, readAt: DAY_ENDS_AT + MINUTE }),
    ).toBeNull();
  });
});
