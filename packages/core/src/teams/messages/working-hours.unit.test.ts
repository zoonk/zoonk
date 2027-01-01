import { describe, expect, it } from "vitest";
import {
  getWorkingMoment,
  getWorkingMomentBefore,
  pickWorkingHours,
  workingHoursSchema,
} from "./working-hours";

const office = pickWorkingHours([null]);
const timeZone = "America/New_York";

function moment(after: string, hours = office) {
  return getWorkingMoment({ after: new Date(after), hours, timeZone }).toISOString();
}

function isOneOfHours(from: string, to: string): boolean {
  return workingHoursSchema.safeParse({ days: [1], from, to }).success;
}

describe("when a message may leave", () => {
  it("is never in less than an hour, which could pass between two runs", () => {
    expect([
      isOneOfHours("09:06", "09:19"),
      isOneOfHours("09:00", "10:00"),
      isOneOfHours("10:00", "09:00"),
    ]).toStrictEqual([false, true, false]);
  });

  it("leaves at once inside working hours, and waits for the next working morning otherwise", () => {
    expect(moment("2026-12-23T15:30:00Z")).toBe("2026-12-23T15:30:00.000Z");
    expect(moment("2026-12-23T10:00:00Z")).toBe("2026-12-23T14:00:00.000Z");
    expect(moment("2026-12-23T23:00:00Z")).toBe("2026-12-24T14:00:00.000Z");
    expect(moment("2026-12-25T23:30:00Z")).toBe("2026-12-28T14:00:00.000Z");
  });

  it("keeps to the clock on their wall when it changes for summer", () => {
    expect(moment("2026-03-06T23:30:00Z")).toBe("2026-03-09T13:00:00.000Z");
  });

  it("reaches somebody who works one day a week", () => {
    const saturdays = { days: [6], from: "10:00", to: "14:00" };

    expect(moment("2026-12-26T19:30:00Z", saturdays)).toBe("2027-01-02T15:00:00.000Z");
  });

  it("invites whoever starts on Monday on Friday morning", () => {
    expect(
      getWorkingMomentBefore({ day: new Date("2026-12-28"), hours: office, timeZone }),
    ).toStrictEqual(new Date("2026-12-25T14:00:00Z"));
  });

  it("takes a team's own hours over the company's, and ignores ones that make no sense", () => {
    const warehouse = { days: [1, 2, 3, 4, 5, 6], from: "06:00", to: "15:00" };

    expect(pickWorkingHours([warehouse, office])).toStrictEqual(warehouse);
    expect(pickWorkingHours([{ days: [], from: "9", to: "8" }, null])).toStrictEqual(office);
  });
});
