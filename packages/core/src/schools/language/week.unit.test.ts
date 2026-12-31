import { describe, expect, it } from "vitest";
import { askedMinutes, beginsOn, classDates, practiceDays } from "./week";

const from = "2026-03-02";

const calendar = [2, 3, 4, 5, 6].map((day) => ({
  date: `2026-03-0${day}`,
  kind: "class" as const,
}));

const dates = classDates(calendar, from);

const rules = [
  { enrollmentIds: [], from, minutes: 20 },
  { enrollmentIds: [], from: "2026-03-09", minutes: 30 },
];

describe("a class's week", () => {
  it.each([
    ["America/Los_Angeles", "2026-03-02T08:00:00Z", "2026-03-09T07:00:00Z"],
    ["America/Sao_Paulo", "2026-03-02T03:00:00Z", "2026-03-09T03:00:00Z"],
  ])("counts finishes and replays at the two local midnights in %s", (timeZone, start, end) => {
    const times = [Date.parse(start) - 1, Date.parse(start), Date.parse(end) - 1, Date.parse(end)];
    const works = times.map((time) => ({ finishedAt: new Date(time), seconds: 90 }));
    const { days, minutes } = practiceDays({ from, timeZone, works });

    expect(minutes).toBe(3);
    expect(days.map((day) => day.seconds)).toStrictEqual([90, 0, 0, 0, 0, 0, 90]);
  });

  it("starts a new amount next week once most class days have passed or an amount already exists", () => {
    expect(beginsOn({ calendar, from, rules: [], today: "2026-03-04" })).toBe(from);
    expect(beginsOn({ calendar, from, rules: [], today: "2026-03-05" })).toBe("2026-03-09");
    expect(beginsOn({ calendar, from, rules, today: from })).toBe("2026-03-09");
    expect(askedMinutes({ dates, enrollmentId: "one", from, joined: from, rules })).toBe(20);
  });

  it("asks nothing on holiday, from someone who joined on Wednesday or from the rest of a split class", () => {
    const first = { dates, enrollmentId: "one", from, joined: from, rules };

    expect(askedMinutes({ ...first, dates: [] })).toBe(0);
    expect(askedMinutes({ ...first, joined: "2026-03-04" })).toBe(0);

    expect(askedMinutes({ ...first, rules: [{ enrollmentIds: ["two"], from, minutes: 20 }] })).toBe(
      0,
    );
  });
});
