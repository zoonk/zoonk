import { describe, expect, it } from "vitest";
import { findAdultDay } from "./adult-day";

const TODAY = new Date("2026-12-28T15:00:00Z");

function answer({
  saved = null,
  today = TODAY,
  ...birth
}: {
  birthMonth?: number;
  birthYear?: number;
  saved?: string | null;
  today?: Date;
}) {
  const { adultOn, needs } = findAdultDay({
    ...birth,
    saved: saved ? new Date(saved) : null,
    today,
  });

  return needs ?? adultOn?.toISOString().slice(0, 10);
}

describe(findAdultDay, () => {
  it("says today for someone whose year leaves no doubt", () => {
    expect(answer({ birthYear: 2007 })).toBe("2026-12-28");
    expect(answer({ birthYear: 1950 })).toBe("2026-12-28");
  });

  it("asks the month only from someone who turns 18 this year", () => {
    expect(answer({})).toBe("birthYear");
    expect(answer({ birthYear: 2090 })).toBe("birthYear");
    expect(answer({ birthYear: 2008 })).toBe("birthMonth");
    expect(answer({ birthMonth: 11, birthYear: 2008 })).toBe("2026-12-28");
    expect(answer({ birthYear: 2008, today: new Date("2026-12-31T10:00:00Z") })).toBe("2026-12-31");
  });

  it("waits for the month to end, since the day isn't known", () => {
    expect(answer({ birthMonth: 12, birthYear: 2008 })).toBe("2027-01-01");

    expect(
      answer({ birthMonth: 3, birthYear: 2008, today: new Date("2026-03-31T10:00:00Z") }),
    ).toBe("2026-04-01");
  });

  it("gives a younger person the first day of the year after they turn 18", () => {
    expect(answer({ birthYear: 2010 })).toBe("2029-01-01");
    expect(answer({ birthMonth: 1, birthYear: 2009 })).toBe("2028-01-01");
  });

  it("takes only the month once the year is known, and nothing once both are", () => {
    const { adultOn } = findAdultDay({ birthYear: 2008, saved: null, today: TODAY });
    const saved = adultOn?.toISOString();

    expect(answer({ birthYear: 1990, saved })).toBe("birthMonth");
    expect(answer({ birthMonth: 12, birthYear: 1990, saved })).toBe("2027-01-01");
    expect(answer({ birthMonth: 5, saved })).toBe("2026-12-28");
    expect(answer({ birthMonth: 5, birthYear: 1990, saved: "2027-01-01" })).toBe("2027-01-01");
  });
});
