import { describe, expect, it } from "vitest";
import { getPhaseWeight } from "./phase-weight";

const foundations = { endDate: "2027-01-24", hours: 90, startDate: "2026-10-12" };
const practice = { endDate: "2027-10-30", hours: 12, startDate: "2027-07-03" };
const final = { endDate: "2027-11-13", hours: 20, startDate: "2027-10-31" };

describe(getPhaseWeight, () => {
  it("weighs a dated phase by its days, first and last both counted", () => {
    expect(getPhaseWeight(foundations)).toBe(105);
  });

  it("draws a long phase with few hours longer than a short one with many", () => {
    expect(getPhaseWeight(practice)).toBeGreaterThan(getPhaseWeight(final));
  });

  it("falls back to the hours for a phase without dates", () => {
    expect(getPhaseWeight({ endDate: null, hours: 14, startDate: null })).toBe(14);
  });

  it("never weighs a phase at zero", () => {
    expect(getPhaseWeight({ endDate: null, hours: 0, startDate: null })).toBe(1);
  });
});
