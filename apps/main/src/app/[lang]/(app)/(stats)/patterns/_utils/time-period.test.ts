import { describe, expect, it } from "vitest";
import { getScoreTimePeriodRange } from "./time-period";

function plain(range: string) {
  return range.replaceAll("\u00A0", " ");
}

describe(getScoreTimePeriodRange, () => {
  it("names each end of a part of the day as the language writes an hour on a 12-hour clock", () => {
    expect(plain(getScoreTimePeriodRange({ locale: "en", period: 0 }))).toBe("12 AM–6 AM");
    expect(plain(getScoreTimePeriodRange({ locale: "en", period: 1 }))).toBe("6 AM–12 PM");
    expect(plain(getScoreTimePeriodRange({ locale: "en", period: 3 }))).toBe("6 PM–12 AM");
    expect(plain(getScoreTimePeriodRange({ locale: "es", period: 3 }))).toBe("6 p.m.–12 a.m.");
    expect(plain(getScoreTimePeriodRange({ locale: "ko", period: 1 }))).toBe("오전 6시–오후 12시");
  });

  it("keeps each end whole, so the range only wraps after its dash", () => {
    expect(getScoreTimePeriodRange({ locale: "en", period: 1 })).not.toContain(" ");
  });

  it("says each part of the day in two-digit hours on a 24-hour clock, the day ending at 24", () => {
    expect(getScoreTimePeriodRange({ locale: "pt", period: 0 })).toBe("00–06");
    expect(getScoreTimePeriodRange({ locale: "de", period: 1 })).toBe("06–12");
    expect(getScoreTimePeriodRange({ locale: "fr", period: 2 })).toBe("12–18");
    expect(getScoreTimePeriodRange({ locale: "pt", period: 3 })).toBe("18–24");
  });
});
