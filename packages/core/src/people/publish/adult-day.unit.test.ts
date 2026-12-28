import { describe, expect, it } from "vitest";
import { findAdultDay } from "./adult-day";

const TODAY = new Date("2026-12-28T15:00:00Z");

function day(answer: { birthMonth?: number; birthYear?: number }, today = TODAY) {
  const found = findAdultDay({ ...answer, today });
  return typeof found === "string" ? found : found.toISOString().slice(0, 10);
}

describe(findAdultDay, () => {
  it("says today for someone whose year leaves no doubt", () => {
    expect(day({ birthYear: 2007 })).toBe("2026-12-28");
    expect(day({ birthYear: 1950 })).toBe("2026-12-28");
  });

  it("asks the month only from someone who turns 18 this year", () => {
    expect(day({})).toBe("year");
    expect(day({ birthYear: 2090 })).toBe("year");
    expect(day({ birthYear: 2008 })).toBe("month");
    expect(day({ birthMonth: 11, birthYear: 2008 })).toBe("2026-12-28");
  });

  it("waits for the month to end, since the day isn't known", () => {
    expect(day({ birthMonth: 12, birthYear: 2008 })).toBe("2027-01-01");

    expect(day({ birthMonth: 3, birthYear: 2008 }, new Date("2026-03-31T10:00:00Z"))).toBe(
      "2026-04-01",
    );
  });

  it("gives a younger person the first day of the year after they turn 18", () => {
    expect(day({ birthYear: 2010 })).toBe("2029-01-01");
    expect(day({ birthMonth: 1, birthYear: 2009 })).toBe("2028-01-01");
  });
});
