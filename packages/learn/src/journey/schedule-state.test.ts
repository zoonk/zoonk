import { describe, expect, it } from "vitest";
import { getPlanDaysLeft } from "./schedule-state";

describe(getPlanDaysLeft, () => {
  const today = "2026-11-25";

  it("counts the days to the goal's date", () => {
    expect(getPlanDaysLeft({ exam: false, paused: false, targetDate: "2026-12-05", today })).toBe(
      10,
    );
  });

  it("counts nothing for a paused goal with its own end date, which the pause moves", () => {
    expect(
      getPlanDaysLeft({ exam: false, paused: true, targetDate: "2026-12-05", today }),
    ).toBeNull();
  });

  it("keeps counting to a paused exam's date, which doesn't move", () => {
    expect(getPlanDaysLeft({ exam: true, paused: true, targetDate: "2026-12-05", today })).toBe(10);
  });

  it("counts nothing without a date or once it has passed", () => {
    expect(getPlanDaysLeft({ exam: false, paused: false, targetDate: null, today })).toBeNull();

    expect(
      getPlanDaysLeft({ exam: true, paused: false, targetDate: "2026-11-24", today }),
    ).toBeNull();
  });
});
